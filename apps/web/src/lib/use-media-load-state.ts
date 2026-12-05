import { useCallback, useState } from "react";
import {
  INITIAL_MEDIA_LOAD_RETRY,
  mediaLoadFailed,
  mediaLoadRetried,
  mediaLoadSucceeded,
} from "./media-load-error";

/** The parent keys the frame by asset and URL. Retrying only remounts its image. */
export function useMediaLoadState() {
  const [loaded, setLoaded] = useState(false);
  const [retry, setRetry] = useState(INITIAL_MEDIA_LOAD_RETRY);
  const imgRef = useCallback((img: HTMLImageElement | null) => {
    if (!img) return;
    let current = true;
    void img.decode().then(
      () => {
        if (!current) return;
        setRetry(mediaLoadSucceeded);
        setLoaded(true);
      },
      () => {
        if (current) setRetry(mediaLoadFailed);
      },
    );
    return () => {
      current = false;
    };
  }, []);
  let state: "ready" | "error" | "loading" = "loading";
  if (retry.failed) state = "error";
  else if (loaded) state = "ready";
  return { imgRef, attempt: retry.attempt, state, retryLoad: () => setRetry(mediaLoadRetried) };
}
