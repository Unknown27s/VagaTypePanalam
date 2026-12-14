import { getDB, getProgressAccount } from '@/db';
import { getAllKeyStats } from '@/db/keyStats';
import { addSessionToOverview, buildSessionOverview, getUnsyncedSessions, markSessionsSynced, notifyTypingProgress } from '@/db/sessions';
import { createDefaultProfile, profileFromOverview } from '@/db/profile';
import type { CloudSyncState, KeyStat, LessonProgress } from '@/db/schema';
import { asRecord, keyStatId, mergeKeyStat, mergeLesson, mergeProfiles, parseSyncData, type SyncData } from './syncData';

const batchSize = 40;
const emptyState: CloudSyncState = { revision: null, stats: {}, lessons: {}, profile: null };
let timer: ReturnType<typeof setTimeout> | undefined;
let syncing = false;
let queued = false;
let retryDelay = 5_000;

function statVersion(stat: KeyStat): string {
  return `${stat.lastPracticed}:${stat.totalAttempts}`;
}

function lessonVersion(lesson: LessonProgress): string {
  return JSON.stringify([lesson.lastAttemptAt, lesson.attempts, lesson.completed, lesson.bestWpm, lesson.bestAccuracy]);
}

export function requestCloudSync(delay = 800): void {
  const account = getProgressAccount();
  if (!account || !navigator.onLine) return;
  if (syncing) {
    queued = true;
    return;
  }
  if (timer) clearTimeout(timer);
  window.dispatchEvent(new CustomEvent('cloud-sync-status', { detail: 'pending' }));
  timer = setTimeout(() => { void sync(account); }, delay);
}

async function sync(account: string) {
  timer = undefined;
  syncing = true;
  let nextSync: number | undefined;
  try {
    nextSync = await exchange(account);
    retryDelay = 5_000;
  } catch (error) {
    window.dispatchEvent(new CustomEvent('cloud-sync-status', { detail: 'pending' }));
    console.error('Cloud sync will retry:', error);
    nextSync = retryDelay;
    retryDelay = Math.min(120_000, retryDelay * 2);
  } finally {
    syncing = false;
    const runAgain = queued;
    queued = false;
    if (nextSync !== undefined || runAgain) requestCloudSync(nextSync);
  }
}

async function exchange(account: string): Promise<number | undefined> {
  const db = await getDB();
  const headers = { 'X-Vanga-Progress-Account': account };
  const saved = await db.get('cloud-sync', account) ?? emptyState;
  const query = saved.revision ? `?since=${encodeURIComponent(saved.revision)}` : '';
  const remoteResponse = await fetch(`/api/sync${query}`, { headers, cache: 'no-store', signal: AbortSignal.timeout(15_000) });
  if (remoteResponse.status === 401) return undefined;
  let state = saved;
  if (remoteResponse.status === 404) {
    if (saved.revision) {
      // The server backup was removed. Keep local data and queue it for a new backup.
      const tx = db.transaction(['sessions', 'cloud-sync'], 'readwrite');
      const store = tx.objectStore('sessions');
      for (let cursor = await store.openCursor(); cursor; cursor = await cursor.continue()) {
        await cursor.update({ ...cursor.value, synced: false, pendingSync: 1 });
      }
      await tx.objectStore('cloud-sync').put(emptyState, account);
      await tx.done;
      state = emptyState;
    }
  } else if (remoteResponse.status !== 204) {
    if (!remoteResponse.ok) throw new Error(`Restore returned ${remoteResponse.status}`);
    const raw: unknown = await remoteResponse.json();
    const remote = parseSyncData(raw, true);
    const revision = asRecord(raw)?.updatedAt;
    if (!remote || typeof revision !== 'string') throw new Error('Invalid cloud backup');
    state = await restore(account, remote, revision);
  }

  const [sessions, keys, lessons, profile] = await Promise.all([
    getUnsyncedSessions(batchSize), getAllKeyStats(),
    db.getAll('lesson-progress'), db.get('user-profile', 'default'),
  ]);
  const stats = keys.filter((stat) => state.stats[keyStatId(stat)] !== statVersion(stat));
  const updatedLessons = lessons.filter((lesson) => state.lessons[lesson.lessonId] !== lessonVersion(lesson));
  const profileVersion = profile?.totalSessions ? JSON.stringify(profile) : null;
  const updatedProfile = profileVersion !== state.profile ? profile : undefined;
  if (!sessions.length && !stats.length && !updatedLessons.length && !updatedProfile) {
    if (state.revision) reportSync(state.revision);
    else window.dispatchEvent(new CustomEvent('cloud-sync-status', { detail: 'ready' }));
    return undefined;
  }

  const response = await fetch('/api/sync', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ baseRevision: state.revision, stats, sessions, profile: updatedProfile, lessons: updatedLessons }),
    signal: AbortSignal.timeout(15_000),
  });
  if (response.status === 401) return undefined;
  if (response.status === 409) return 1000;
  if (response.status === 429) return Math.max(5000, (Number(response.headers.get('Retry-After')) || 10) * 1000);
  if (!response.ok) throw new Error(`Backup returned ${response.status}`);
  const data: { updatedAt: string } = await response.json();
  if (typeof data.updatedAt !== 'string') throw new Error('Backup did not return a revision');
  await markSessionsSynced(sessions.map((session) => session.id));
  await db.put('cloud-sync', {
    revision: data.updatedAt,
    stats: { ...state.stats, ...Object.fromEntries(stats.map((stat) => [keyStatId(stat), statVersion(stat)])) },
    lessons: { ...state.lessons, ...Object.fromEntries(updatedLessons.map((item) => [item.lessonId, lessonVersion(item)])) },
    profile: profileVersion,
  }, account);
  if (sessions.length === batchSize) return 1000;
  reportSync(data.updatedAt);
  return undefined;
}

async function restore(account: string, remote: SyncData, revision: string): Promise<CloudSyncState> {
  const db = await getDB();
  const tx = db.transaction(['sessions', 'language-key-stats', 'lesson-progress', 'user-profile', 'session-overview', 'cloud-sync'], 'readwrite');
  const sessions = tx.objectStore('sessions');
  const stats = tx.objectStore('language-key-stats');
  const lessons = tx.objectStore('lesson-progress');
  const profiles = tx.objectStore('user-profile');
  const summaries = tx.objectStore('session-overview');
  const overview = await summaries.get('overview') ?? buildSessionOverview(await sessions.getAll());
  for (const session of remote.sessions) {
    const local = await sessions.get(session.id);
    if (!local) {
      await sessions.add({ ...session, synced: true, pendingSync: 0 });
      addSessionToOverview(overview, session);
    } else if (local.pendingSync) {
      await sessions.put({ ...local, synced: true, pendingSync: 0 });
    }
  }
  for (const stat of remote.stats) {
    const local = await stats.get([stat.language, stat.char]);
    const merged = mergeKeyStat(local, stat);
    if (local !== merged) await stats.put(merged);
  }
  for (const lesson of remote.lessons) {
    await lessons.put(mergeLesson(await lessons.get(lesson.lessonId), lesson));
  }
  const localProfile = await profiles.get('default') ?? null;
  const profile = mergeProfiles(localProfile, remote.profile) ?? createDefaultProfile();
  const state = {
    revision,
    stats: Object.fromEntries(remote.stats.map((stat) => [keyStatId(stat), statVersion(stat)])),
    lessons: Object.fromEntries(remote.lessons.map((lesson) => [lesson.lessonId, lessonVersion(lesson)])),
    profile: remote.profile?.totalSessions ? JSON.stringify(remote.profile) : null,
  };
  await Promise.all([
    profiles.put(profileFromOverview(profile, overview)),
    summaries.put(overview, 'overview'),
    tx.objectStore('cloud-sync').put(state, account),
    tx.done,
  ]);
  notifyTypingProgress();
  if (remote.lessons.length) window.dispatchEvent(new Event('lesson-progress-updated'));
  return state;
}

function reportSync(updatedAt: string): void {
  window.dispatchEvent(new CustomEvent('cloud-sync-status', { detail: 'synced' }));
  window.dispatchEvent(new CustomEvent('cloud-sync-complete', { detail: { updatedAt } }));
}
