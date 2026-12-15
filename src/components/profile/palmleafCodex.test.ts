import { describe, expect, it } from 'vitest';
import { CODEX_CARDS, getCodexCard, getCodexKural } from './palmleafCodex';

describe('The Palmleaf Codex', () => {
  it('has seven card designs across five difficulty tiers', () => {
    expect(Object.keys(CODEX_CARDS)).toHaveLength(7);
    expect(new Set(Object.values(CODEX_CARDS).map(card => card.tier)).size).toBe(5);
  });
  it('uses the letters couplet for Tamil Scribe even in English stats', () => {
    expect(getCodexKural('tamil-typist', 'en')?.number).toBe(392);
    expect(getCodexKural('tamil-typist', 'ta')?.lines[0]).toContain('எழுத்தென்ப');
  });
  it('uses an English quote when appropriate and a related couplet in Tamil', () => {
    expect(getCodexKural('on-fire', 'en')).toBeNull();
    expect(getCodexCard('on-fire')?.quote).toContain('flame');
    expect(getCodexKural('on-fire', 'ta')?.number).toBe(619);
  });
  it('leaves achievements outside the collection unchanged', () => {
    expect(getCodexCard('perfectionist')).toBeUndefined();
    expect(getCodexKural('perfectionist', 'ta')).toBeNull();
  });
});
