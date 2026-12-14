export interface WeeklyBook {
  id: string;
  title: string;
  description: string | null;
  words: string[];
}

export function normalizeBookQuotes(text: string): string {
  return text
    .replace(/[\u2018\u2019\u201A\u201B\u02BC\u2032\uFF07]|&(?:lsquo|rsquo|apos|#0*(?:39|821[6-9])|#x0*(?:27|201[89ab]));/gi, "'")
    .replace(/[\u201C\u201D\u201E\u201F\u00AB\u00BB\u2033\uFF02]|&(?:ldquo|rdquo|laquo|raquo|quot|#0*(?:34|822[0-3])|#x0*(?:22|201[c-f]));/gi, '"');
}

export function extractPracticeBookWords(content: string): string[] {
  const text = normalizeBookQuotes(content)
    .replace(/[.,!?;:]+(?=['"]|\s|$)/g, '')
    .replace(/[.,!?;:—–\s]+/g, ' ')
    .trim()
    .toLowerCase();
  return text ? text.split(' ') : [];
}

/** Let the physical quote key type punctuation when the prompt expects it,
 * while preserving its normal Tamil mapping when the prompt expects a letter. */
export function resolveBookInput(typed: string, mapped: string, expected: string | null): string {
  const normalized = normalizeBookQuotes(typed);
  return normalized === expected || normalized !== typed ? normalized : mapped;
}
