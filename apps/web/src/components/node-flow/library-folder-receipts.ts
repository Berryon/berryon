import { z } from "zod";

const base = {
  version: z.literal(1),
  id: z.guid(),
  ownerId: z.string().min(1),
  folder: z.object({ id: z.guid(), name: z.string().min(1).max(100) }),
};
const receiptSchema = z.discriminatedUnion("action", [
  z.object({ ...base, action: z.literal("copy"), parentId: z.guid() }),
  z.object({ ...base, action: z.literal("delete") }),
]);
export type LibraryFolderReceipt = z.infer<typeof receiptSchema>;
type ReceiptStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const key = (ownerId: string) => `berryon-library-folder-action:v1:${ownerId}`;

export function createLibraryFolderReceiptStore(
  storage: () => ReceiptStorage = () => localStorage,
) {
  const read = (ownerId: string): LibraryFolderReceipt | null => {
    try {
      const raw = storage().getItem(key(ownerId));
      if (!raw) return null;
      const parsed = receiptSchema.safeParse(JSON.parse(raw));
      return parsed.success && parsed.data.ownerId === ownerId ? parsed.data : null;
    } catch {
      return null;
    }
  };
  return {
    read,
    write(receipt: LibraryFolderReceipt) {
      try {
        const browserStorage = storage();
        const raw = browserStorage.getItem(key(receipt.ownerId));
        if (raw) {
          const existing = receiptSchema.safeParse(JSON.parse(raw));
          if (
            !existing.success ||
            existing.data.ownerId !== receipt.ownerId ||
            existing.data.id !== receipt.id
          )
            return false;
        }
        const value = JSON.stringify(receiptSchema.parse(receipt));
        browserStorage.setItem(key(receipt.ownerId), value);
        return browserStorage.getItem(key(receipt.ownerId)) === value;
      } catch {
        return false;
      }
    },
    clear(receipt: LibraryFolderReceipt) {
      try {
        const browserStorage = storage();
        const raw = browserStorage.getItem(key(receipt.ownerId));
        if (raw === null) return true;
        const existing = receiptSchema.safeParse(JSON.parse(raw));
        if (
          !existing.success ||
          existing.data.ownerId !== receipt.ownerId ||
          existing.data.id !== receipt.id
        )
          return false;
        browserStorage.removeItem(key(receipt.ownerId));
        return browserStorage.getItem(key(receipt.ownerId)) === null;
      } catch {
        return false;
      }
    },
  };
}
