import { describe, expect, it } from 'vitest';
import { extractPracticeBookWords, normalizeBookQuotes, resolveBookInput } from './practiceBook';

describe('weekly book quotes', () => {
  it('keeps apostrophes and quotation marks attached to the text in reading order', () => {
    expect(extractPracticeBookWords('“Don’t,” she read.\n‘Go.’ &quot;Yes&quot;')).toEqual([
      '"don\'t"', 'she', 'read', "'go'", '"yes"',
    ]);
  });

  it('decodes typographic quotes stored as EPUB entities', () => {
    expect(normalizeBookQuotes('&#x201c;Tamil&#8221; &#8216;தமிழ்&#x2019;')).toBe('"Tamil" \'தமிழ்\'');
  });

  it('accepts straight or smart quote input without stealing the Tamil99 letter', () => {
    expect(resolveBookInput("'", 'ய', "'")).toBe("'");
    expect(resolveBookInput("'", 'ய', 'ய')).toBe('ய');
    expect(resolveBookInput('’', '’', "'")).toBe("'");
    expect(resolveBookInput('“', '“', '"')).toBe('"');
  });
});
