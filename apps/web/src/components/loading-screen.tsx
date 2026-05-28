import type { DotLottieReactProps } from "@lottiefiles/dotlottie-react";
import * as React from "react";

export const LOADING_ANIMATION_SRC = "/animations/berryon-loader-light.json";

const DotLottieReact = React.lazy(async () => {
  const module = await import("@lottiefiles/dotlottie-react");
  return { default: module.DotLottieReact as React.ComponentType<DotLottieReactProps> };
});

export function LoadingScreen() {
  return (
    <output
      className="fixed inset-0 z-50 flex items-center justify-center bg-background"
      aria-label="Loading Berryon"
    >
      <div className="relative flex h-36 w-36 items-center justify-center">
        <div className="berryon-loader-fallback" aria-hidden={true} />
        <React.Suspense fallback={null}>
          <DotLottieReact
            src={LOADING_ANIMATION_SRC}
            loop
            autoplay
            className="berryon-loader-animation"
            renderConfig={{ autoResize: true }}
            aria-hidden={true}
          />
        </React.Suspense>
      </div>
    </output>
  );
}
