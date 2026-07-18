interface CanvasImportSeedDependencies {
  placeMedia: () => Promise<void>;
  requestSave: () => void;
  onSettled: () => void;
  reportFailure: (error: unknown) => void;
  onCancelled?: () => void;
  onSucceeded?: () => void;
  isCancelled?: () => boolean;
}

interface SettledCallbackRef {
  current: () => void;
}

type CanvasImportSeedAttempt = symbol;

interface TrackedAttempt {
  token: CanvasImportSeedAttempt;
  status: "in-flight" | "completed";
}

export function createCanvasImportSeedLifecycle(onSettledRef: SettledCallbackRef) {
  let activeMediaId: string | null = null;
  const attempts = new Map<string, TrackedAttempt>();

  function release(mediaId: string, token: CanvasImportSeedAttempt) {
    const trackedAttempt = attempts.get(mediaId);
    if (trackedAttempt?.token === token && trackedAttempt.status === "in-flight") {
      attempts.delete(mediaId);
    }
  }

  return {
    attach(mediaId: string) {
      activeMediaId = mediaId;
    },
    detach(mediaId: string) {
      if (activeMediaId === mediaId) activeMediaId = null;
    },
    begin(mediaId: string) {
      if (attempts.has(mediaId)) return null;
      const token = Symbol(mediaId);
      attempts.set(mediaId, { token, status: "in-flight" });
      return token;
    },
    canCommit(mediaId: string, token: CanvasImportSeedAttempt) {
      const trackedAttempt = attempts.get(mediaId);
      return (
        activeMediaId === mediaId &&
        trackedAttempt?.token === token &&
        trackedAttempt.status === "in-flight"
      );
    },
    cancel(mediaId: string, token: CanvasImportSeedAttempt) {
      release(mediaId, token);
    },
    complete(mediaId: string, token: CanvasImportSeedAttempt) {
      const trackedAttempt = attempts.get(mediaId);
      if (trackedAttempt?.token === token && trackedAttempt.status === "in-flight") {
        attempts.set(mediaId, { token, status: "completed" });
      }
    },
    fail(mediaId: string, token: CanvasImportSeedAttempt) {
      release(mediaId, token);
    },
    settle() {
      onSettledRef.current();
    },
  };
}

export async function runCanvasImportSeed({
  placeMedia,
  requestSave,
  onSettled,
  reportFailure,
  onCancelled = () => undefined,
  onSucceeded = () => undefined,
  isCancelled = () => false,
}: CanvasImportSeedDependencies) {
  try {
    await placeMedia();
    if (isCancelled()) {
      onCancelled();
      return;
    }
    requestSave();
    onSucceeded();
    onSettled();
  } catch (error) {
    const cancelled = isCancelled();
    reportFailure(error);
    if (!cancelled) onSettled();
  }
}
