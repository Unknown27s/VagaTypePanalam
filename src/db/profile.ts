/**
 * VangaTypePanalam — User Profile CRUD Operations
 */

import { getDB } from './index';
import type { UserProfile, Language, KeyboardLayout, Theme, SessionOverview } from './schema';
import { getLocalDateString } from '@/engine/statsCalculator';

const DEFAULT_PROFILE_ID = 'default';

// ─────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────

/**
 * Get the user profile (creates a default one if none exists).
 */
export async function getProfile(): Promise<UserProfile> {
  const db = await getDB();
  const tx = db.transaction('user-profile', 'readwrite');
  const profile = await tx.store.get(DEFAULT_PROFILE_ID);
  if (profile) return profile;

  const defaultProfile = createDefaultProfile();
  await tx.store.put(defaultProfile);
  await tx.done;
  return defaultProfile;
}

/**
 * Update the user profile (partial update).
 */
export async function updateProfile(
  updates: Partial<Omit<UserProfile, 'id'>>
): Promise<UserProfile> {
  const current = await getProfile();
  return _applyAndSave(current, updates);
}

/**
 * Unlock new keys for the user (ignores already-unlocked keys).
 */
export async function unlockKeys(keys: string[]): Promise<void> {
  const profile = await getProfile();
  const existingKeys = new Set(profile.unlockedKeys);   // O(1) lookup
  const newKeys = keys.filter((k) => !existingKeys.has(k));

  if (newKeys.length > 0) {
    await _applyAndSave(profile, {
      unlockedKeys: [...profile.unlockedKeys, ...newKeys],
    });
  }
}

/**
 * Advance the user's current level.
 */
export async function advanceLevel(): Promise<number> {
  const profile = await getProfile();
  const newLevel = Math.min(profile.currentLevel + 1, 30);
  await _applyAndSave(profile, { currentLevel: newLevel });
  return newLevel;
}

/** Update language preference. */
export async function setLanguage(language: Language): Promise<void> {
  await updateProfile({ language });
}

/** Update keyboard layout preference. */
export async function setKeyboardLayout(layout: KeyboardLayout): Promise<void> {
  await updateProfile({ keyboardLayout: layout });
}

/** Update theme preference. */
export async function setTheme(theme: Theme): Promise<void> {
  await updateProfile({ theme });
}

// ─────────────────────────────────────────────
// Private Helpers
// ─────────────────────────────────────────────

/**
 * Merges updates onto an already-fetched profile and persists it.
 * Avoids the double-read that occurred when updateProfile() called getProfile() internally.
 */
async function _applyAndSave(
  current: UserProfile,
  updates: Partial<Omit<UserProfile, 'id'>>
): Promise<UserProfile> {
  const db = await getDB();
  const updated: UserProfile = { ...current, ...updates };
  await db.put('user-profile', updated);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('profile-updated', { detail: updated }));
  }

  return updated;
}

/**
 * Returns the ISO date string for the day before a given YYYY-MM-DD string.
 */
function getPreviousDay(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00`);
  d.setDate(d.getDate() - 1);
  return getLocalDateString(d);
}

export function createDefaultProfile(): UserProfile {
  return {
    id: DEFAULT_PROFILE_ID,
    displayName: 'Typist',
    language: 'en',
    keyboardLayout: 'qwerty',
    theme: 'dark',
    createdAt: Date.now(),
    lastSessionAt: 0,
    totalSessions: 0,
    totalTimeMs: 0,
    bestWpm: 0,
    currentLevel: 1,
    unlockedKeys: ['f', 'j'],
    currentStreak: 0,
    longestStreak: 0,
    lastActiveDay: '',
    dailyActivity: {},
  };
}

export function profileFromOverview(profile: UserProfile, overview: SessionOverview): UserProfile {
  const dailyActivity = { ...profile.dailyActivity };
  for (const [day, totals] of Object.entries(overview.days)) {
    dailyActivity[day] = Math.max(dailyActivity[day] ?? 0, totals.timeMs);
  }
  const days = Object.keys(dailyActivity).filter((day) => dailyActivity[day] > 0).sort();
  let tail = 0;
  let longestStreak = profile.longestStreak;
  for (let index = 0; index < days.length; index++) {
    tail = days[index - 1] === getPreviousDay(days[index]) ? tail + 1 : 1;
    longestStreak = Math.max(longestStreak, tail);
  }
  const totalSessions = Math.max(profile.totalSessions, overview.count);
  const totalTimeMs = Math.max(profile.totalTimeMs, overview.timeMs);
  const bestWpm = Math.max(profile.bestWpm, ...Object.values(overview.peak));
  const level = 1 + Math.floor(totalTimeMs / (300 * 60_000)) + Math.floor(totalSessions / 100)
    + Math.floor(bestWpm / 50);
  return {
    ...profile, dailyActivity, totalSessions, totalTimeMs, bestWpm, longestStreak,
    lastSessionAt: Math.max(profile.lastSessionAt, overview.lastSessionAt),
    currentLevel: Math.max(profile.currentLevel, Math.min(level, 30)),
    currentStreak: days.length ? tail : profile.currentStreak,
    lastActiveDay: days.at(-1) ?? profile.lastActiveDay,
  };
}
