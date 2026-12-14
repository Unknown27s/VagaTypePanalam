/**
 * VangaTypePanalam — Sessions CRUD Operations
 */

import { getDB } from './index';
import type { Session, Language, SessionOverview, SessionTotals } from './schema';
import { createDefaultProfile, profileFromOverview } from './profile';
import { getLocalDateString } from '@/engine/statsCalculator';

function emptyTotals(): SessionTotals {
  return { count: 0, timeMs: 0, wpmSum: 0, accuracySum: 0 };
}

function addToTotals(totals: SessionTotals, session: Session): void {
  totals.count++;
  totals.timeMs += session.durationMs;
  totals.wpmSum += session.wpm;
  totals.accuracySum += session.accuracy;
}

export function addSessionToOverview(overview: SessionOverview, session: Session): void {
  const day = getLocalDateString(new Date(session.endedAt));
  const totals = overview.days[day] ??= emptyTotals();
  addToTotals(totals, session);
  addToTotals(overview, session);
  overview.peak[session.language] = Math.max(overview.peak[session.language] ?? 0, session.wpm);
  overview.lastSessionAt = Math.max(overview.lastSessionAt, session.endedAt);
}

export function buildSessionOverview(sessions: Session[]): SessionOverview {
  const overview: SessionOverview = { ...emptyTotals(), days: {}, peak: {}, lastSessionAt: 0 };
  for (const session of sessions) addSessionToOverview(overview, session);
  return overview;
}

export function notifyTypingProgress(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('typing-progress-updated'));
}

/**
 * Save a completed session.
 */
export async function saveSession(session: Session): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['sessions', 'session-overview', 'user-profile'], 'readwrite');
  const sessions = tx.objectStore('sessions');
  const summaries = tx.objectStore('session-overview');
  const profiles = tx.objectStore('user-profile');
  if (await sessions.getKey(session.id) !== undefined) return;
  const overview = await summaries.get('overview') ?? buildSessionOverview(await sessions.getAll());
  const profile = await profiles.get('default') ?? createDefaultProfile();
  addSessionToOverview(overview, session);
  await Promise.all([
    sessions.put({ ...session, synced: false, pendingSync: 1 }),
    summaries.put(overview, 'overview'),
    profiles.put(profileFromOverview(profile, overview)),
    tx.done,
  ]);
  notifyTypingProgress();
}

export async function getPracticeSummary(language?: Language) {
  const db = await getDB();
  const tx = db.transaction(['sessions', 'session-overview'], 'readwrite');
  const summaries = tx.objectStore('session-overview');
  let overview = await summaries.get('overview');
  if (!overview) {
    overview = buildSessionOverview(await tx.objectStore('sessions').getAll());
    await summaries.put(overview, 'overview');
  }
  await tx.done;
  const today = overview.days[getLocalDateString(new Date())];
  const aggregate = today ?? overview;
  return {
    wpm: aggregate.count ? Math.round(aggregate.wpmSum / aggregate.count) : null,
    accuracy: aggregate.count ? aggregate.accuracySum / aggregate.count : null,
    todayTimeMs: today?.timeMs ?? 0,
    peakWpm: language ? overview.peak[language] ?? 0 : 0,
  };
}

/**
 * Get a session by ID.
 */
export async function getSession(id: string): Promise<Session | undefined> {
  const db = await getDB();
  return db.get('sessions', id);
}

/**
 * Get all sessions (most recent first).
 */
export async function getAllSessions(): Promise<Session[]> {
  const db = await getDB();
  const sessions = await db.getAll('sessions');
  return sessions.sort((a, b) => b.startedAt - a.startedAt);
}

/**
 * Get sessions started at or after a given timestamp (most recent first).
 */
export async function getSessionsSince(startedAtMs: number): Promise<Session[]> {
  const db = await getDB();
  const sessions = await db.getAllFromIndex(
    'sessions',
    'by-date',
    IDBKeyRange.lowerBound(startedAtMs)
  );
  return sessions.sort((a, b) => b.startedAt - a.startedAt);
}

/**
 * Get sessions by language (most recent first).
 */
export async function getSessionsByLanguage(
  language: Language
): Promise<Session[]> {
  const db = await getDB();
  const sessions = await db.getAllFromIndex(
    'sessions',
    'by-language',
    language
  );
  return sessions.sort((a, b) => b.startedAt - a.startedAt);
}

/**
 * Get recent N sessions.
 */
export async function getRecentSessions(n: number = 10): Promise<Session[]> {
  if (n <= 0) return [];
  const db = await getDB();
  const index = db.transaction('sessions').store.index('by-date');
  const sessions: Session[] = [];
  for (let cursor = await index.openCursor(null, 'prev'); cursor; cursor = await cursor.continue()) {
    sessions.push(cursor.value);
    if (sessions.length >= n) break;
  }
  return sessions;
}

/**
 * Get unsynced sessions (for background sync).
 */
export async function getUnsyncedSessions(limit: number): Promise<Session[]> {
  const db = await getDB();
  const sessions = await db.getAllFromIndex('sessions', 'by-pending-sync', 1, limit);
  return sessions.map(({ pendingSync: _pendingSync, ...session }) => session);
}

/**
 * Mark sessions as synced.
 */
export async function markSessionsSynced(ids: string[]): Promise<void> {
  const db = await getDB();
  const tx = db.transaction('sessions', 'readwrite');
  const store = tx.objectStore('sessions');
  for (const id of ids) {
    const session = await store.get(id);
    if (session) {
      await store.put({ ...session, synced: true, pendingSync: 0 });
    }
  }
  await tx.done;
}

/**
 * Get typing stats summary from sessions.
 */
export async function getStatsSummary(language?: Language) {
  const sessions = language
    ? await getSessionsByLanguage(language)
    : await getAllSessions();

  if (sessions.length === 0) {
    return {
      totalSessions: 0,
      totalTimeMs: 0,
      avgWpm: 0,
      bestWpm: 0,
      avgAccuracy: 0,
      totalChars: 0,
      recentWpms: [] as number[],
    };
  }

  const totalTimeMs = sessions.reduce((sum, s) => sum + s.durationMs, 0);
  const avgWpm = Math.round(
    sessions.reduce((sum, s) => sum + s.wpm, 0) / sessions.length
  );
  const bestWpm = Math.max(...sessions.map((s) => s.wpm));
  const avgAccuracy =
    sessions.reduce((sum, s) => sum + s.accuracy, 0) / sessions.length;
  const totalChars = sessions.reduce((sum, s) => sum + s.totalChars, 0);
  const recentWpms = sessions.slice(0, 20).map((s) => s.wpm);

  return {
    totalSessions: sessions.length,
    totalTimeMs,
    avgWpm,
    bestWpm,
    avgAccuracy,
    totalChars,
    recentWpms,
  };
}

/**
 * Generate a UUID for session IDs using crypto API.
 * Falls back to crypto.getRandomValues (available in all modern
 * browsers and Node.js 19+) if crypto.randomUUID is missing.
 */
export function generateSessionId(): string {
  if (typeof crypto !== 'undefined') {
    if (crypto.randomUUID) return crypto.randomUUID();
    // Fallback using crypto.getRandomValues (available in all secure contexts)
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
    bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
  }
  // Last-resort fallback (should never reach here in modern runtimes)
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}
