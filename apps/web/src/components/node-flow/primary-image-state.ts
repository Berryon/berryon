import type { NodeFlowMedia } from "@repo/shared";

type MediaIdentity = Pick<NodeFlowMedia, "id" | "url">;
type Dimensions = { width: number; height: number };
export interface PrimaryImageFrame {
  requestId: number;
  src: string;
  media: MediaIdentity;
  phase: "current" | "pending" | "previous";
}
interface Target {
  src: string;
  media: MediaIdentity;
}
interface Scheduling {
  afterTwoFrames: (commit: () => void) => () => void;
  afterFade: (cleanup: () => void) => () => void;
}
interface Callbacks {
  change: (frames: readonly PrimaryImageFrame[]) => void;
  load: (media: MediaIdentity, dimensions: Dimensions) => void;
}

function sameTarget(a: Target, b: Target) {
  return a.src === b.src && a.media.id === b.media.id && a.media.url === b.media.url;
}

/** Per-primary-image requests only: canonical identity remains separate from its display URL. */
export function createPrimaryImageState(
  initial: Target,
  callbacks: Callbacks,
  schedule: Scheduling,
) {
  let desired = initial;
  let frames: readonly PrimaryImageFrame[] = [{ ...initial, requestId: 0, phase: "current" }];
  let alive = true;
  let sequence = 0;
  let epoch = 0;
  let cancelPaint: (() => void) | null = null;
  let cancelFade: (() => void) | null = null;
  const loaded = new Set<number>();
  const publish = (next: readonly PrimaryImageFrame[]) => {
    frames = next;
    callbacks.change(next);
  };
  const cancel = () => {
    epoch += 1;
    cancelPaint?.();
    cancelFade?.();
    cancelPaint = null;
    cancelFade = null;
  };
  const currentRequest = (requestId: number) =>
    alive && frames.some((frame) => frame.requestId === requestId && sameTarget(frame, desired));
  return {
    getFrames: () => frames,
    activate() {
      alive = true;
    },
    desire(next: Target) {
      if (!alive || sameTarget(next, desired)) return;
      desired = next;
      cancel();
      const current = frames.find((frame) => frame.phase === "current");
      if (!current) return;
      if (sameTarget(current, next)) publish([current]);
      else publish([current, { ...next, requestId: ++sequence, phase: "pending" }]);
    },
    async load(requestId: number, dimensions: Dimensions, decode: () => Promise<unknown>) {
      if (
        !currentRequest(requestId) ||
        loaded.has(requestId) ||
        ![dimensions.width, dimensions.height].every((value) => Number.isFinite(value) && value > 0)
      )
        return;
      const frame = frames.find((item) => item.requestId === requestId);
      if (!frame || frame.phase === "previous") return;
      loaded.add(requestId);
      const pendingEpoch = epoch;
      callbacks.load({ ...frame.media }, dimensions);
      if (frame.phase !== "pending" || pendingEpoch !== epoch || !currentRequest(requestId)) return;
      try {
        await decode();
      } catch {
        // A successful load remains usable when the browser's optional decode promise rejects.
      }
      if (pendingEpoch !== epoch || !currentRequest(requestId)) return;
      cancelPaint = schedule.afterTwoFrames(() => {
        cancelPaint = null;
        if (pendingEpoch !== epoch || !currentRequest(requestId)) return;
        const previous = frames.find((item) => item.phase === "current");
        const pending = frames.find(
          (item) => item.requestId === requestId && item.phase === "pending",
        );
        if (!previous || !pending) return;
        publish([
          { ...previous, phase: "previous" },
          { ...pending, phase: "current" },
        ]);
        cancelFade = schedule.afterFade(() => {
          cancelFade = null;
          if (alive && pendingEpoch === epoch)
            publish(frames.filter((item) => item.phase !== "previous"));
        });
      });
    },
    error(requestId: number) {
      if (!currentRequest(requestId)) return;
      loaded.add(requestId);
      const frame = frames.find((item) => item.requestId === requestId);
      if (frame?.phase !== "pending") return;
      cancel();
      // Keep the last visible image; never report a failed new identity as successfully loaded.
      publish(frames.filter((item) => item.requestId !== requestId));
    },
    dispose() {
      alive = false;
      cancel();
    },
  };
}
