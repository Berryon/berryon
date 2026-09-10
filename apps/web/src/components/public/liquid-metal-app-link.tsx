import type { ShaderMount } from "@paper-design/shaders";
import { ArrowRight } from "@phosphor-icons/react";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { ROUTES } from "@/lib/routes";

export function LiquidMetalAppLink({ label }: { label: string }) {
  const surfaceRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const surface = surfaceRef.current;
    if (!surface) return;

    const motion = window.matchMedia("(prefers-reduced-motion: no-preference)");
    let mount: ShaderMount | undefined;
    let disposed = false;
    // ShaderMount already pauses when offscreen or when the document is hidden.
    const update = () => mount?.setSpeed(motion.matches ? 0.6 : 0);
    motion.addEventListener("change", update);

    void import("@paper-design/shaders")
      .then(({ ShaderMount, liquidMetalFragmentShader }) => {
        if (disposed) return;
        mount = new ShaderMount(
          surface,
          liquidMetalFragmentShader,
          {
            u_colorBack: [0, 0, 0, 1],
            u_colorTint: [1, 1, 1, 1],
            u_repetition: 4,
            u_softness: 0.5,
            u_shiftRed: 0.3,
            u_shiftBlue: 0.3,
            u_distortion: 0,
            u_contour: 0,
            u_angle: 45,
            u_scale: 8,
            u_shape: 1,
            u_isImage: false,
            u_fit: 1,
            u_rotation: 0,
            u_originX: 0.5,
            u_originY: 0.5,
            u_worldWidth: 0,
            u_worldHeight: 0,
            u_offsetX: 0.1,
            u_offsetY: -0.1,
          },
          undefined,
          0,
        );
        update();
      })
      .catch(() => {
        // The static metallic border remains usable if WebGL or the chunk is unavailable.
        mount?.dispose();
        mount = undefined;
        surface.replaceChildren();
      });

    return () => {
      disposed = true;
      motion.removeEventListener("change", update);
      mount?.dispose();
    };
  }, []);

  return (
    <Button
      asChild
      className="home-canvas-entry mt-7 h-14 min-w-44 gap-3 rounded-full border-0 px-7 text-base"
    >
      <a href={ROUTES.HOME} data-testid="hero-open-app">
        <span ref={surfaceRef} className="home-entry-metal" aria-hidden />
        <span className="relative">{label}</span>
        <ArrowRight aria-hidden className="relative size-4!" />
      </a>
    </Button>
  );
}
