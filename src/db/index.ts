/**
 * VangaTypePanalam — IndexedDB Initialization
 *
 * Uses the 'idb' library for Promise-based IndexedDB access.
 * Singleton pattern ensures only one DB connection is created.
 */

import { openDB, type IDBPDatabase } from 'idb';
import type { VANGADB } from './schema';

const DB_NAME = 'VANGA-typing-db';
const DB_VERSION = 3;

let dbInstance: Promise<IDBPDatabase<VANGADB>> | null = null;
let account: string | null = null;
let configured = false;
let resolveDatabaseName: (name: string) => void;
const databaseName = new Promise<string>((resolve) => { resolveDatabaseName = resolve; });
const localAccountKey = 'vanga-progress-account';

export function getProgressAccount(): string | null {
  return account;
}

export function getLastProgressAccount(): string | null {
  try {
    return localStorage.getItem(localAccountKey);
  } catch {
    return null;
  }
}

/** Keep asynchronous saves on their original account when a user switches. */
export function configureProgressScope(nextAccount: string | null): void {
  if (configured) {
    if (account !== nextAccount) window.location.reload();
    return;
  }
  configured = true;
  account = nextAccount;

  let name = account ? `${DB_NAME}-account-${account}` : `${DB_NAME}-guest`;
  try {
    const ownerKey = 'vanga-legacy-progress-owner';
    const owner = localStorage.getItem(ownerKey);
    if (account && !owner) localStorage.setItem(ownerKey, account);
    if (!owner || owner === account) name = DB_NAME;
    if (account) localStorage.setItem(localAccountKey, account);
    else localStorage.removeItem(localAccountKey);
  } catch { /* Use separate databases if storage cannot remember the legacy owner. */ }
  resolveDatabaseName(name);
}

/**
 * Get the database instance (creates it on first call).
 * Safe to call multiple times — returns the same instance.
 */
export async function getDB(): Promise<IDBPDatabase<VANGADB>> {
  if (!dbInstance) dbInstance = databaseName.then((name) => openDB<VANGADB>(name, DB_VERSION, {
    upgrade(db, oldVersion, _newVersion, transaction) {
      // ── Store 1: User Profile ──
      if (!db.objectStoreNames.contains('user-profile')) {
        db.createObjectStore('user-profile', { keyPath: 'id' });
      }

      // ── Store 2: Per-Key Statistics ──
      if (!db.objectStoreNames.contains('key-stats')) {
        const keyStatsStore = db.createObjectStore('key-stats', {
          keyPath: 'char',
        });
        keyStatsStore.createIndex('by-language', 'language', {
          unique: false,
        });
        keyStatsStore.createIndex('by-confidence', 'confidence', {
          unique: false,
        });
        // Boolean index workaround: store as string 'true'/'false'
        keyStatsStore.createIndex('by-weak', 'isWeak', { unique: false });
      }

      // ── Store 3: Session History ──
      if (!db.objectStoreNames.contains('sessions')) {
        const sessionsStore = db.createObjectStore('sessions', {
          keyPath: 'id',
        });
        sessionsStore.createIndex('by-date', 'startedAt', { unique: false });
        sessionsStore.createIndex('by-synced', 'synced', { unique: false });
        sessionsStore.createIndex('by-language', 'language', { unique: false });
      }

      // ── Store 4: Lesson Progress ──
      if (!db.objectStoreNames.contains('lesson-progress')) {
        const lessonStore = db.createObjectStore('lesson-progress', {
          keyPath: 'lessonId',
        });
        lessonStore.createIndex('by-language', 'language', { unique: false });
        lessonStore.createIndex('by-level', 'level', { unique: false });
      }

      // ── Store 5: Sync Queue ──
      if (!db.objectStoreNames.contains('sync-queue')) {
        db.createObjectStore('sync-queue', {
          keyPath: 'id',
          autoIncrement: true,
        });
      }

      // ── Store 6: Word Cache (lazy-loaded word banks) ──
      if (!db.objectStoreNames.contains('word-cache')) {
        db.createObjectStore('word-cache', { keyPath: 'language' });
      }

      if (oldVersion < 3) {
        const languageKeys = db.createObjectStore('language-key-stats', { keyPath: ['language', 'char'] });
        languageKeys.createIndex('by-language', 'language');
        db.createObjectStore('session-overview');
        db.createObjectStore('cloud-sync');
        const sessions = transaction.objectStore('sessions');
        sessions.createIndex('by-pending-sync', 'pendingSync');
        // Older versions never recorded per-account acknowledgements.
        if (oldVersion > 0) {
          void (async () => {
            const keyStats = await transaction.objectStore('key-stats').getAll();
            for (const stat of keyStats) await languageKeys.put(stat);
            for (let cursor = await sessions.openCursor(); cursor; cursor = await cursor.continue()) {
              await cursor.update({ ...cursor.value, pendingSync: 1 });
            }
          })().catch(() => transaction.abort());
        }
      }
    },
    blocking() {
      closeDB();
    },
  })).catch((error) => {
    dbInstance = null;
    throw error;
  });

  return dbInstance;
}

/**
 * Close the database connection (for cleanup).
 */
export function closeDB(): void {
  if (dbInstance) {
    void dbInstance.then((db) => db.close());
    dbInstance = null;
  }
}
