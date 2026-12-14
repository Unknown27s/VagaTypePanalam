import type { KeyStat, LessonProgress, Session, UserProfile } from '@/db/schema';

export interface SyncData {
  stats: KeyStat[];
  sessions: Session[];
  profile: UserProfile | null;
  lessons: LessonProgress[];
}

export function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function numericFields(row: Record<string, unknown>, fields: string[]): boolean {
  return fields.every((name) => {
    const value = row[name];
    return typeof value === 'number' && Number.isFinite(value) && value >= 0;
  });
}

function isLanguage(value: unknown): boolean {
  return value === 'en' || value === 'ta' || value === 'tanglish';
}

function isDateStamp(value: unknown): boolean {
  return typeof value === 'number' && value >= 0 && value <= 8_640_000_000_000_000;
}

function isSession(value: unknown): value is Session {
  const row = asRecord(value);
  return !!row && typeof row.id === 'string' && row.id.length > 0 && row.id.length <= 100
    && isLanguage(row.language) && ['practice', 'test', 'lesson'].includes(String(row.mode))
    && isDateStamp(row.startedAt) && isDateStamp(row.endedAt)
    && numericFields(row, ['durationMs', 'wpm', 'rawWpm', 'accuracy', 'totalChars', 'correctChars', 'errorChars', 'level'])
    && typeof row.text === 'string' && typeof row.synced === 'boolean'
    && Array.isArray(row.keystrokeLog) && row.keystrokeLog.every((entry: unknown) => {
      const key = asRecord(entry);
      return !!key && typeof key.char === 'string' && typeof key.correct === 'boolean'
        && numericFields(key, ['latencyMs']);
    });
}

function isKeyStat(value: unknown): value is KeyStat {
  const row = asRecord(value);
  return !!row && typeof row.char === 'string' && row.char.length > 0 && row.char.length <= 16
    && isLanguage(row.language) && isDateStamp(row.lastPracticed) && typeof row.isWeak === 'boolean'
    && numericFields(row, ['totalAttempts', 'correctAttempts', 'accuracy', 'avgLatencyMs', 'confidence'])
    && Array.isArray(row.recentCorrect) && row.recentCorrect.length <= 50
    && row.recentCorrect.every((item: unknown) => typeof item === 'boolean')
    && Array.isArray(row.recentLatencies) && row.recentLatencies.length <= 20
    && row.recentLatencies.every((item: unknown) => typeof item === 'number' && Number.isFinite(item) && item >= 0);
}

function isLesson(value: unknown): value is LessonProgress {
  const row = asRecord(value);
  return !!row && typeof row.lessonId === 'string' && row.lessonId.length > 0 && row.lessonId.length <= 100
    && isLanguage(row.language) && typeof row.completed === 'boolean' && isDateStamp(row.lastAttemptAt)
    && numericFields(row, ['level', 'bestWpm', 'bestAccuracy', 'attempts']);
}

function isProfile(value: unknown): value is UserProfile {
  const row = asRecord(value);
  const days = asRecord(row?.dailyActivity);
  return !!row && row.id === 'default' && typeof row.displayName === 'string'
    && isLanguage(row.language) && ['qwerty', 'tamil99', 'phonetic'].includes(String(row.keyboardLayout))
    && (row.theme === 'light' || row.theme === 'dark')
    && isDateStamp(row.createdAt) && isDateStamp(row.lastSessionAt)
    && typeof row.lastActiveDay === 'string'
    && numericFields(row, ['totalSessions', 'totalTimeMs', 'bestWpm', 'currentLevel', 'currentStreak', 'longestStreak'])
    && Array.isArray(row.unlockedKeys) && row.unlockedKeys.every((key: unknown) => typeof key === 'string')
    && !!days && Object.entries(days).every(([day, time]) =>
      /^\d{4}-\d{2}-\d{2}$/.test(day) && typeof time === 'number' && Number.isFinite(time) && time >= 0);
}

export function parseSyncData(value: unknown, strict = false): SyncData | null {
  const row = asRecord(value);
  if (!row) return null;
  const { lessons: storedLessons, ...profileFields } = asRecord(row.profile) ?? {};
  const profile = isProfile(profileFields) ? profileFields : null;
  const sessions = Array.isArray(row.sessions) ? row.sessions.filter(isSession) : [];
  const stats = Array.isArray(row.stats) ? row.stats.filter(isKeyStat) : [];
  const rawLessons = row.lessons ?? storedLessons ?? [];
  const lessons = Array.isArray(rawLessons) ? rawLessons.filter(isLesson) : [];
  if (strict && (!Array.isArray(row.sessions) || sessions.length !== row.sessions.length
    || !Array.isArray(row.stats) || stats.length !== row.stats.length
    || !Array.isArray(rawLessons) || lessons.length !== rawLessons.length
    || (row.profile != null && !profile))) return null;
  return { sessions, stats, profile, lessons };
}

export function keyStatId(stat: KeyStat): string {
  return `${stat.language}:${stat.char}`;
}

export function mergeKeyStat(current: KeyStat | undefined, incoming: KeyStat): KeyStat {
  if (!current || incoming.lastPracticed > current.lastPracticed
    || (incoming.lastPracticed === current.lastPracticed && incoming.totalAttempts > current.totalAttempts)) return incoming;
  return current;
}

export function mergeLesson(current: LessonProgress | undefined, incoming: LessonProgress): LessonProgress {
  if (!current) return incoming;
  return {
    ...current,
    completed: current.completed || incoming.completed,
    bestWpm: Math.max(current.bestWpm, incoming.bestWpm),
    bestAccuracy: Math.max(current.bestAccuracy, incoming.bestAccuracy),
    attempts: Math.max(current.attempts, incoming.attempts),
    lastAttemptAt: Math.max(current.lastAttemptAt, incoming.lastAttemptAt),
  };
}

export function mergeProfiles(current: UserProfile | null, incoming: UserProfile | null): UserProfile | null {
  if (!current || !incoming) return current ?? incoming;
  const latest = incoming.lastSessionAt > current.lastSessionAt ? incoming : current;
  const dailyActivity = { ...current.dailyActivity };
  for (const [day, time] of Object.entries(incoming.dailyActivity)) {
    dailyActivity[day] = Math.max(dailyActivity[day] ?? 0, time);
  }
  return {
    ...latest, dailyActivity,
    createdAt: Math.min(current.createdAt, incoming.createdAt),
    totalSessions: Math.max(current.totalSessions, incoming.totalSessions),
    totalTimeMs: Math.max(current.totalTimeMs, incoming.totalTimeMs),
    bestWpm: Math.max(current.bestWpm, incoming.bestWpm),
    currentLevel: Math.max(current.currentLevel, incoming.currentLevel),
    longestStreak: Math.max(current.longestStreak, incoming.longestStreak),
    unlockedKeys: [...new Set([...current.unlockedKeys, ...incoming.unlockedKeys])],
  };
}

export function mergeSyncData(current: SyncData, incoming: SyncData): SyncData {
  const sessions = new Map(current.sessions.map((session) => [session.id, session]));
  for (const session of incoming.sessions) {
    if (!sessions.has(session.id)) sessions.set(session.id, session);
  }
  const stats = new Map(current.stats.map((stat) => [keyStatId(stat), stat]));
  for (const stat of incoming.stats) {
    const key = keyStatId(stat);
    stats.set(key, mergeKeyStat(stats.get(key), stat));
  }
  const lessons = new Map(current.lessons.map((item) => [item.lessonId, item]));
  for (const item of incoming.lessons) lessons.set(item.lessonId, mergeLesson(lessons.get(item.lessonId), item));
  return {
    sessions: [...sessions.values()],
    stats: [...stats.values()],
    lessons: [...lessons.values()],
    profile: mergeProfiles(current.profile, incoming.profile),
  };
}
