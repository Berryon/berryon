import { useState } from "react";

export function useBrokenMedia(src: string | null | undefined) {
  const [broken, setBroken] = useState<string | null>(null);
  return {
    src: src && broken !== src ? src : undefined,
    onError: () => setBroken(src ?? null),
  };
}
