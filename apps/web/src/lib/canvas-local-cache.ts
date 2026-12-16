/**
 * Local-first IndexedDB snapshot cache for Berryon canvas projects.
 * Eliminates the loading screen on warm project re-opens (<20ms local hydration)
 * while the authoritative server fetch revalidates in the background.
 */

const DB_NAME = "berryon-canvas-cache-v1";
const STORE_NAME = "projects";
const DB_VERSION = 1;
const MAX_CACHED_PROJECTS = 20;
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const READ_TIMEOUT_MS = 120;

export interface CachedCanvasProjectData {
  id: string;
  userId: string;
  name: string;
  description?: string | null;
  defaultChatComposerMode?: "agent" | "generate-image" | "generate-video" | null;
  deliverablesEnabled?: boolean;
  supportsCanvasDelta?: boolean;
  canvasRevision?: number;
  reviewRevision?: number;
  canvasData?: unknown;
  images?: Array<{
    id: string;
    r2Url: string;
    mediaType: string;
    prompt?: string | null;
    model?: string | null;
    aspectRatio?: string | null;
    imageSize?: string | null;
    width?: number;
    height?: number;
  }>;
}

interface StoredCanvasRecord {
  key: string;
  userId: string;
  projectId: string;
  canvasRevision?: number;
  reviewRevision: number;
  updatedAt: number;
  project: CachedCanvasProjectData;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function isIndexedDbAvailable(): boolean {
  return typeof window !== "undefined" && typeof window.indexedDB !== "undefined";
}

function makeCacheKey(userId: string, projectId: string): string {
  return `${userId}:${projectId}`;
}

function openCacheDb(): Promise<IDBDatabase | null> {
  if (!isIndexedDbAvailable()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: "key" });
          store.createIndex("updatedAt", "updatedAt", { unique: false });
          store.createIndex("projectId", "projectId", { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
      request.onblocked = () => {
        dbPromise = null;
        resolve(null);
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });

  return dbPromise;
}

export async function getCachedCanvasProject(
  userId: string,
  projectId: string,
): Promise<CachedCanvasProjectData | null> {
  if (!userId || !projectId || !isIndexedDbAvailable()) return null;

  const readPromise = (async () => {
    const db = await openCacheDb();
    if (!db) return null;

    return await new Promise<CachedCanvasProjectData | null>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readonly");
        const store = tx.objectStore(STORE_NAME);
        const request = store.get(makeCacheKey(userId, projectId));
        request.onsuccess = () => {
          const record = request.result as StoredCanvasRecord | undefined;
          if (
            !record ||
            record.userId !== userId ||
            record.project.userId !== userId ||
            record.projectId !== projectId
          ) {
            resolve(null);
            return;
          }
          if (Date.now() - record.updatedAt > CACHE_TTL_MS) {
            resolve(null);
            return;
          }
          resolve(record.project);
        };
        request.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  })();

  // Never block canvas boot if IndexedDB is slow or locked in a background tab.
  return await Promise.race([
    readPromise,
    new Promise<null>((resolve) => {
      setTimeout(() => resolve(null), READ_TIMEOUT_MS);
    }),
  ]);
}

function pruneOldEntries(db: IDBDatabase): void {
  try {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const index = store.index("updatedAt");
    const keysToDelete: IDBValidKey[] = [];
    let count = 0;

    // Walk newest-first; drop anything beyond MAX_CACHED_PROJECTS.
    const cursorRequest = index.openCursor(null, "prev");
    cursorRequest.onsuccess = () => {
      const cursor = cursorRequest.result;
      if (!cursor) {
        for (const key of keysToDelete) {
          store.delete(key);
        }
        return;
      }
      count += 1;
      if (count > MAX_CACHED_PROJECTS) {
        keysToDelete.push(cursor.primaryKey);
      }
      cursor.continue();
    };
  } catch {
    // Best-effort LRU pruning.
  }
}

const lastPersistedRevision = new Map<string, string>();
const pendingIdleWrites = new Map<string, () => void>();

function scheduleIdleWrite(key: string, fn: () => void): void {
  const cancelPrevious = pendingIdleWrites.get(key);
  cancelPrevious?.();

  if (typeof window !== "undefined" && typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(
      () => {
        pendingIdleWrites.delete(key);
        fn();
      },
      { timeout: 2_000 },
    );
    pendingIdleWrites.set(key, () => window.cancelIdleCallback(id));
    return;
  }

  const timer = setTimeout(() => {
    pendingIdleWrites.delete(key);
    fn();
  }, 500);
  pendingIdleWrites.set(key, () => clearTimeout(timer));
}

export function putCachedCanvasProject(userId: string, project: CachedCanvasProjectData): void {
  if (!userId || project.userId !== userId || !project.id || !isIndexedDbAvailable()) return;

  const key = makeCacheKey(userId, project.id);
  const canvasRevision = project.canvasRevision ?? 0;
  const reviewRevision = project.reviewRevision ?? 0;
  const revisionKey = `${canvasRevision}:${reviewRevision}`;
  // Deduplicate writes for the same revision so saves never clone large snapshots redundantly.
  if (lastPersistedRevision.get(key) === revisionKey) return;
  lastPersistedRevision.set(key, revisionKey);

  scheduleIdleWrite(key, () => {
    void openCacheDb().then((db) => {
      if (!db) return;
      try {
        const record: StoredCanvasRecord = {
          key,
          userId,
          projectId: project.id,
          canvasRevision,
          reviewRevision,
          updatedAt: Date.now(),
          project: {
            id: project.id,
            userId: project.userId,
            name: project.name,
            description: project.description,
            defaultChatComposerMode: project.defaultChatComposerMode,
            deliverablesEnabled: project.deliverablesEnabled,
            supportsCanvasDelta: project.supportsCanvasDelta,
            canvasRevision: project.canvasRevision,
            reviewRevision: project.reviewRevision,
            canvasData: project.canvasData,
          },
        };
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).put(record);
        tx.oncomplete = () => pruneOldEntries(db);
      } catch {
        // Ignore quota exceeded / private mode errors.
      }
    });
  });
}

export function clearCachedCanvasProjects(): void {
  for (const cancel of pendingIdleWrites.values()) cancel();
  pendingIdleWrites.clear();
  lastPersistedRevision.clear();
  if (!isIndexedDbAvailable()) return;

  void openCacheDb().then((db) => {
    if (!db) return;
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).clear();
    } catch {
      // Ignore storage errors.
    }
  });
}

export function deleteCachedCanvasProject(userId: string, projectId: string): void {
  if (!userId || !projectId || !isIndexedDbAvailable()) return;
  const key = makeCacheKey(userId, projectId);
  pendingIdleWrites.get(key)?.();
  pendingIdleWrites.delete(key);
  lastPersistedRevision.delete(key);

  void openCacheDb().then((db) => {
    if (!db) return;
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(key);
    } catch {
      // Ignore storage errors.
    }
  });
}
