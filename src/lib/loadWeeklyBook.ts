import { normalizeBookQuotes, type WeeklyBook } from './practiceBook';

const url = '/api/practice-book/active';

export async function loadWeeklyBook(signal: AbortSignal): Promise<WeeklyBook | null> {
  const cache = await window.caches?.open('vanga-weekly-book-v1').catch(() => undefined);
  const cached = await cache?.match(url).catch(() => undefined);

  if (navigator.onLine) {
    try {
      const etag = cached?.headers.get('etag');
      const response = await fetch(url, { signal, headers: etag ? { 'If-None-Match': etag } : {} });
      if (response.status === 404) return null;
      if (response.ok) {
        const payload: { book?: WeeklyBook } = await response.clone().json();
        if (payload.book?.words.length) {
          await cache?.put(url, response).catch(() => {});
          return payload.book;
        }
      }
    } catch (error) {
      if (signal.aborted) throw error;
    }
  }

  if (cached) {
    const payload: { book?: WeeklyBook } = await cached.json();
    if (payload.book?.words.length) return payload.book;
  }

  // Keep existing offline copies usable after upgrading.
  const legacy = localStorage.getItem('vanga-weekly-book');
  if (legacy) {
    const book: WeeklyBook = JSON.parse(legacy);
    if (book.words?.length) {
      return { id: book.id, title: book.title, description: book.description, words: book.words.map(normalizeBookQuotes) };
    }
  }
  return null;
}
