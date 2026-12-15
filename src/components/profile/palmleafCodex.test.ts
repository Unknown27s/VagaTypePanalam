import { describe, expect, it } from 'vitest';
import { calculateEarnedBadges, calculateBadgeProgress } from '@/engine/gamification';
import type { Session, UserProfile } from '@/db/schema';
import { ACHIEVEMENT_ART, ACHIEVEMENT_CARDS, getAchievementCard, getAchievementReading } from './palmleafCodex';

describe('Tamil achievement cards', () => {
  it('supports twelve existing achievement IDs and five difficulty tiers', () => {
    expect(Object.keys(ACHIEVEMENT_CARDS)).toHaveLength(12);
    expect(new Set(Object.values(ACHIEVEMENT_CARDS).map(card => card.tier)).size).toBe(5);
  });
  it('includes original art, Tamil titles and a back for every card', () => {
    for (const [id, card] of Object.entries(ACHIEVEMENT_CARDS)) {
      expect(card.title).toMatch(/[\u0b80-\u0bff]/);
      expect(card.mission).toMatch(/[\u0b80-\u0bff]/);
      expect(card.art === 'scroll' || card.art in ACHIEVEMENT_ART).toBe(true);
      expect(getAchievementReading(id as keyof typeof ACHIEVEMENT_CARDS)).toBeTruthy();
    }
  });
  it('keeps Tamil reading and English quote attached to the badge', () => {
    expect(getAchievementReading('tamil-typist')).toMatchObject({type:'kural',number:392});
    expect(getAchievementReading('comeback-king')).toMatchObject({type:'kural',number:666});
    expect(getAchievementReading('speed-demon')).toMatchObject({type:'quote',quote:'Find your rhythm, and let speed follow.'});
    expect(getAchievementCard('perfectionist')).toBeUndefined();
  });
});

describe('Collectible unlocks', () => {
  const week = 7 * 24 * 60 * 60 * 1000;
  const sessions = [
    {startedAt: 0, wpm: 20, accuracy: .9, durationMs: 60000, totalChars: 100, language: 'ta'},
    {startedAt: week, wpm: 20, accuracy: .9, durationMs: 60000, totalChars: 100, language: 'en'},
  ] as Session[];
  it('retains Ember Keeper after a break and earns Phoenix', () => {
    const profile = {currentStreak: 1, longestStreak: 7, currentLevel: 1, unlockedKeys: []} as unknown as UserProfile;
    expect(calculateEarnedBadges(sessions, profile).earned).toEqual(expect.arrayContaining(['on-fire', 'comeback-king']));
    expect(calculateBadgeProgress('on-fire', sessions, profile).percentage).toBe(100);
  });
  it('shows the same Phoenix progress and unlock for a local guest', () => {
    expect(calculateBadgeProgress('comeback-king', sessions, null).percentage).toBe(100);
    expect(calculateEarnedBadges(sessions, null).earned).toContain('comeback-king');
  });
});
