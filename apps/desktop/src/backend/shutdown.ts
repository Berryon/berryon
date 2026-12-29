export function createShutdownHandler(shutdown: () => Promise<void>, exit: (code: number) => void) {
  let stopping = false;
  return async (signal = false) => {
    if (stopping) {
      if (signal) exit(1);
      return;
    }
    stopping = true;
    const deadline = setTimeout(() => exit(1), 3500);
    try {
      await shutdown();
      exit(0);
    } catch (error) {
      console.error("[Desktop Backend] Shutdown error:", error);
      exit(1);
    } finally {
      clearTimeout(deadline);
    }
  };
}
