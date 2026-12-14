import { getProgressAccount } from '@/db';

interface BookPosition {
  position: number;
  updatedAt: number;
}

function storageKey(bookId: string, account: string | null): string {
  return `vanga-book-position:${JSON.stringify([account, bookId])}`;
}

export async function readBookPosition(bookId: string): Promise<number> {
  const account = getProgressAccount();
  let local: BookPosition | null = null;
  try {
    local = JSON.parse(localStorage.getItem(storageKey(bookId, account)) ?? 'null');
    const owner = localStorage.getItem('vanga-legacy-progress-owner');
    const legacyPosition = localStorage.getItem('vanga-book-position');
    if (!local && legacyPosition !== null && (!owner || owner === account)) {
      const legacyBook = JSON.parse(localStorage.getItem('vanga-weekly-book') ?? 'null');
      const position = Number(legacyPosition);
      if (legacyBook?.id === bookId && Number.isSafeInteger(position) && position >= 0) {
        local = { position, updatedAt: 0 };
        localStorage.setItem(storageKey(bookId, account), JSON.stringify(local));
        localStorage.removeItem('vanga-book-position');
      }
    }
  } catch { /* Storage can be unavailable. */ }

  if (account && navigator.onLine) {
    try {
      const response = await fetch(`/api/reading-progress?bookId=${encodeURIComponent(bookId)}`, {
        headers: { 'X-Vanga-Progress-Account': account },
        signal: AbortSignal.timeout(3000),
      });
      if (response.ok) {
        const remote = await response.json();
        if (remote.updatedAt && Date.parse(remote.updatedAt) > (local?.updatedAt ?? 0)) {
          try {
            localStorage.setItem(storageKey(bookId, account), JSON.stringify({
              position: remote.position, updatedAt: Date.parse(remote.updatedAt),
            }));
          } catch { /* Position is still available for this session. */ }
          return remote.position;
        }
        if (local) void sendBookPosition(account, bookId, local);
      }
    } catch { /* Keep the local position when the network is unavailable. */ }
  }
  return local?.position ?? 0;
}

export function saveBookPosition(bookId: string, position: number): void {
  const account = getProgressAccount();
  const value = { position, updatedAt: Date.now() };
  try {
    localStorage.setItem(storageKey(bookId, account), JSON.stringify(value));
  } catch { /* The signed-in user can still save remotely. */ }
  if (account && navigator.onLine) void sendBookPosition(account, bookId, value);
}

async function sendBookPosition(account: string, bookId: string, value: BookPosition): Promise<void> {
  try {
    await fetch('/api/reading-progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Vanga-Progress-Account': account },
      body: JSON.stringify({ bookId, ...value }),
    });
  } catch { /* Retry from the local copy on the next visit. */ }
}
