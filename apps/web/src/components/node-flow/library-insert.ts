import { type NodeFlowMedia, nodeFlowNodeSchema } from "@repo/shared";
import { readNodeFlowVideoDuration } from "@/lib/node-flow-frame";
import type { InsertNodeFlowLibraryMedia, NodeFlowLibraryAsset } from "./library-types";

export interface LibraryInsertScope {
  open: boolean;
  ownerId: string | null;
  projectId: string;
  disabled: boolean;
  /** When set, the asset is copied from this team library instead of the personal library. */
  teamId?: string;
}

export function libraryCopiedMedia(response: unknown): {
  type: "image" | "video";
  media: NodeFlowMedia;
} {
  if (!response || typeof response !== "object") throw new Error("library.invalidCopy");
  const value = response as Record<string, unknown>;
  if (value.mediaType !== "image" && value.mediaType !== "video")
    throw new Error("library.invalidCopy");
  const positiveDimension = (dimension: unknown) =>
    typeof dimension === "number" && Number.isInteger(dimension) && dimension > 0;
  const media = nodeFlowNodeSchema.shape.media.unwrap().safeParse({
    id: value.id,
    url: value.r2Url,
    ...(positiveDimension(value.width) && { width: value.width }),
    ...(positiveDimension(value.height) && { height: value.height }),
  });
  if (!media.success) throw new Error("library.invalidCopy");
  return { type: value.mediaType, media: media.data };
}

export function createLibraryInsert({
  copy,
  readVideoDuration = readNodeFlowVideoDuration,
  onInsert,
  notify,
}: {
  copy: (input: { assetId: string; projectId: string; teamId?: string }) => Promise<unknown>;
  readVideoDuration?: (url: string) => Promise<number | undefined>;
  onInsert: InsertNodeFlowLibraryMedia;
  notify: () => void;
}) {
  let scope: LibraryInsertScope | null = null;
  let epoch = 0;
  let mounted = true;
  let pending: { id: string; epoch: number } | null = null;
  let message: string | null = null;
  const active = () => mounted && scope?.open && scope.ownerId && !scope.disabled;
  const valid = (attempt: NonNullable<typeof pending>) =>
    !!active() && attempt.epoch === epoch && pending === attempt;
  return {
    sync(next: LibraryInsertScope) {
      if (
        !scope ||
        next.open !== scope.open ||
        next.ownerId !== scope.ownerId ||
        next.projectId !== scope.projectId ||
        next.disabled !== scope.disabled
      ) {
        epoch += 1;
        pending = null;
        message = null;
      }
      scope = { ...next };
    },
    mount() {
      mounted = true;
    },
    dispose() {
      mounted = false;
      epoch += 1;
      pending = null;
      message = null;
    },
    snapshot: () => ({ pendingId: pending?.id ?? null, message }),
    async insert(asset: NodeFlowLibraryAsset, point?: { x: number; y: number }) {
      if (!active() || pending || !scope?.projectId) return;
      const attempt = { id: asset.id, epoch };
      const projectId = scope.projectId;
      const title = asset.title;
      pending = attempt;
      message = null;
      notify();
      let failure = "library.copyFailed";
      try {
        const response = await copy({ assetId: attempt.id, projectId });
        if (!valid(attempt)) return;
        failure = "library.invalidCopy";
        const copied = libraryCopiedMedia(response);
        if (copied.type === "video") {
          const duration = await readVideoDuration(copied.media.url).catch(() => undefined);
          if (!valid(attempt)) return;
          if (
            duration !== undefined &&
            nodeFlowNodeSchema.shape.media.unwrap().shape.duration.safeParse(duration).success
          )
            copied.media.duration = duration;
        }
        failure = "library.insertRejected";
        if (
          (point
            ? onInsert(copied.type, copied.media, title, point)
            : onInsert(copied.type, copied.media, title)) !== true
        )
          throw new Error(failure);
      } catch (error) {
        if (valid(attempt)) {
          message = failure;
          if (failure === "library.copyFailed" && error && typeof error === "object") {
            const details = error as { status?: unknown; code?: unknown };
            if (details.code === "INSUFFICIENT_STORAGE") message = "library.storageFull";
            else if (
              typeof details.status === "number" &&
              details.status >= 400 &&
              details.status < 500 &&
              details.status !== 408
            )
              message = "library.copyRejected";
          }
        }
      } finally {
        if (valid(attempt)) {
          pending = null;
          notify();
        }
      }
    },
  };
}
