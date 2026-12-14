import { describe, expect, it } from 'vitest';
import type { KeyStat, Session } from '@/db/schema';
import { mergeSyncData, parseSyncData, type SyncData } from './syncData';

const empty: SyncData = { stats: [], sessions: [], profile: null, lessons: [] };

function session(id: string): Session {
  return {
    id, language: 'en', mode: 'practice', startedAt: 1, endedAt: 2001, durationMs: 2000,
    wpm: 15, rawWpm: 15, accuracy: 1, totalChars: 5, correctChars: 5, errorChars: 0,
    text: 'hello', keystrokeLog: [], synced: false, level: 1,
  };
}

function stat(language: KeyStat['language'], lastPracticed: number): KeyStat {
  return {
    language, char: 'a', lastPracticed, totalAttempts: 2, correctAttempts: 2, accuracy: 1,
    avgLatencyMs: 150, recentLatencies: [150], recentCorrect: [true], confidence: 1, isWeak: false,
  };
}

describe('cloud backup merging', () => {
  it('preserves both devices’ history and deduplicates retried uploads', () => {
    const first = { ...empty, sessions: [session('first')] };
    const second = { ...empty, sessions: [session('second'), session('first')] };
    const merged = mergeSyncData(first, second);
    expect(merged.sessions.map((item) => item.id)).toEqual(['first', 'second']);
    expect(mergeSyncData(merged, second)).toEqual(merged);
  });

  it('keeps distinct languages and prefers the latest sample for a key', () => {
    const first = { ...empty, stats: [stat('en', 3), stat('tanglish', 2)] };
    const second = { ...empty, stats: [stat('en', 1), stat('tanglish', 4)] };
    expect(mergeSyncData(first, second).stats).toEqual([stat('en', 3), stat('tanglish', 4)]);
  });

  it('rejects malformed uploads but preserves valid records in an old backup', () => {
    const payload = { ...empty, sessions: [session('old'), { id: 'invalid' }] };
    expect(parseSyncData(payload, true)).toBeNull();
    expect(parseSyncData(payload)?.sessions).toEqual([session('old')]);
  });
});
