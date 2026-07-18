interface CanvasImportSeedDependencies {
  placeMedia: () => Promise<void>;
  requestSave: () => void;
  onSettled: () => void;
  reportFailure: (error: unknown) => void;
  isCancelled?: () => boolean;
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
