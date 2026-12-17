import { useCallback, useEffect, useState } from "react";

type Canvas = "design" | "video";
const unsaved = new Set<Canvas>();
const memory = new Map<Canvas, unknown>();
let storage: Promise<IDBDatabase> | undefined;

function database() {
  storage ??= new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open("berryon-public-demo-v1", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("projects");
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  return storage;
}

export function useDraft<T>(canvas: Canvas) {
  const [draft, setDraft] = useState<{ value?: T }>();
  const [pending, setPending] = useState(0);
  const [temporary, setTemporary] = useState(unsaved.has(canvas));
  const failed = useCallback(() => {
    unsaved.add(canvas);
    setTemporary(true);
  }, [canvas]);
  useEffect(() => {
    let active = true;
    async function read() {
      if (!memory.has(canvas)) {
        try {
          const db = await database();
          const value = await new Promise<T>((resolve, reject) => {
            const request = db.transaction("projects").objectStore("projects").get(canvas);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
          });
          if (!memory.has(canvas)) memory.set(canvas, value);
        } catch {
          if (active) failed();
        }
      }
      if (active) setDraft({ value: memory.get(canvas) as T | undefined });
    }
    void read();
    return () => {
      active = false;
    };
  }, [canvas, failed]);
  const save = useCallback(
    async (value: T) => {
      memory.set(canvas, value);
      setPending((n) => n + 1);
      try {
        const db = await database();
        const tx = db.transaction("projects", "readwrite");
        await new Promise<void>((resolve, reject) => {
          tx.onabort = () => reject(tx.error);
          tx.oncomplete = () => resolve();
          tx.objectStore("projects").put(value, canvas);
        });
        unsaved.delete(canvas);
        setTemporary(false);
      } catch {
        failed();
      } finally {
        setPending((n) => n - 1);
      }
    },
    [canvas, failed],
  );
  const saving = pending > 0;
  useEffect(() => {
    if (!saving) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saving]);
  return { draft, save, temporary, saving };
}

export function download(blob: Blob, name: string) {
  const link = document.createElement("a");
  link.download = name;
  link.href = URL.createObjectURL(blob);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
