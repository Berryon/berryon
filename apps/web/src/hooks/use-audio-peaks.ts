import { useEffect, useMemo, useState } from "react";
import { type AudioPeaks, loadAudioPeaks, readAudioPeaks } from "@/lib/audio-peaks";

export function useAudioPeaks(
  urls: readonly (string | null | undefined)[],
): ReadonlyMap<string, AudioPeaks> {
  const key = JSON.stringify([...new Set(urls.filter(Boolean))]);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let mounted = true;
    for (const url of JSON.parse(key) as string[])
      if (!readAudioPeaks(url))
        void loadAudioPeaks(url).then((peaks) => {
          if (mounted && peaks) setVersion((value) => value + 1);
        });
    return () => {
      mounted = false;
    };
  }, [key]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a finished decode adds to the shared cache
  return useMemo(() => {
    const known = new Map<string, AudioPeaks>();
    for (const url of JSON.parse(key) as string[]) {
      const peaks = readAudioPeaks(url);
      if (peaks) known.set(url, peaks);
    }
    return known;
  }, [key, version]);
}
