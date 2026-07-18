interface CanvasImportSeedDependencies {
  placeMedia: () => Promise<void>;
  requestSave: () => void;
  onSettled: () => void;
  reportFailure: (error: unknown) => void;
  isCancelled?: () => boolean;
}

interface SettledCallbackRef {
  current: () => void;
}

export function createCanvasImportSeedLifecycle(onSettledRef: SettledCallbackRef) {
  let importedMediaId: string | null = null;
  let activeMediaId: string | null = null;

  return {
    attach(mediaId: string) {
      activeMediaId = mediaId;
    },
    detach(mediaId: string) {
      if (activeMediaId === mediaId) activeMediaId = null;
    },
    isActive(mediaId: string) {
      return activeMediaId === mediaId;
    },
    begin(mediaId: string) {
      if (importedMediaId === mediaId) return false;
      importedMediaId = mediaId;
      return true;
    },
    fail(mediaId: string) {
      if (importedMediaId === mediaId) importedMediaId = null;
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
  isCancelled = () => false,
}: CanvasImportSeedDependencies) {
  try {
    await placeMedia();
    requestSave();
  } catch (error) {
    reportFailure(error);
  } finally {
    if (!isCancelled()) onSettled();
  }
}
