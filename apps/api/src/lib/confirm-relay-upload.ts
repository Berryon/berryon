import { eq } from "drizzle-orm";
import { type AppDatabase, getDb } from "../db";
import { type aiImages, type assets, user } from "../db/schema";
import type { IR2Service } from "../services/types";
import { deleteRelayObject, getUploadRelay, moveRelayObject } from "./upload-relay";

type Upload = {
  table: typeof assets | typeof aiImages;
  userId: string;
  key: string;
  contentType: string;
  fileSize: number;
  maxBytes: number;
  r2: IR2Service;
};

async function recorded(db: Pick<AppDatabase, "select">, { table, key }: Upload) {
  const [row] = await db.select({ id: table.id }).from(table).where(eq(table.r2Key, key)).limit(1);
  return Boolean(row);
}

async function discardUnconfirmed(upload: Upload) {
  try {
    await getDb().transaction(async (tx) => {
      await tx.select({ id: user.id }).from(user).where(eq(user.id, upload.userId)).for("update");
      if (!(await recorded(tx, upload)) && (await upload.r2.headObject(upload.key)))
        await upload.r2.delete(upload.key);
    });
  } catch {
    console.warn("Unconfirmed upload cleanup failed");
  }
}

const pending = new Map<string, Promise<void>>();

export async function confirmWithRelay<T, E extends Response>(
  upload: Upload,
  confirm: () => Promise<T>,
  mismatch: () => E,
): Promise<T | E> {
  const relay = getUploadRelay();
  if (!relay) return confirm();
  const { key, r2, contentType, fileSize, maxBytes } = upload;
  const previous = pending.get(key);
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  pending.set(key, promise);
  try {
    await previous;
    if ((await r2.headObject(key)) || (await recorded(getDb(), upload))) return await confirm();
    const moved = await moveRelayObject(relay, key, contentType, fileSize, maxBytes);
    if (moved === "invalid") return mismatch();
    if (moved === "missing") return await confirm();
    let accepted = false;
    try {
      const result = await confirm();
      accepted = !(result instanceof Response) || result.ok;
      return result;
    } finally {
      if (accepted) await deleteRelayObject(key);
      else if (moved === "created") await discardUnconfirmed(upload);
    }
  } finally {
    resolve();
    if (pending.get(key) === promise) pending.delete(key);
  }
}
