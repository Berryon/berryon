import { BerryonLoadingMark } from "./common/berryon-loading-mark";

export function LoadingScreen() {
  return (
    <output
      className="fixed inset-0 z-50 flex items-center justify-center bg-background"
      aria-label="Loading Berryon"
    >
      <BerryonLoadingMark />
    </output>
  );
}
