import type { ShaderMount } from "@paper-design/shaders";
import { useEffect, useRef } from "react";

export type ShaderAtmosphereVariant = "hero-light" | "cinema-dark" | "closing-dark";

type Props = {
  variant: ShaderAtmosphereVariant;
  className?: string;
};

const SHADER_PRESETS: Record<
  ShaderAtmosphereVariant,
  {
    colors: string[];
    distortion: number;
    swirl: number;
    grainMixer: number;
    grainOverlay: number;
    speed: number;
    scale: number;
    fallbackClass: string;
  }
> = {
  "hero-light": {
    colors: ["#f7f6f4", "#f3e5cf", "#e7c391", "#dce5f2", "#f6f2eb"],
    distortion: 0.72,
    swirl: 0.35,
    grainMixer: 0.08,
    grainOverlay: 0.04,
    speed: 0.24,
    scale: 1.15,
    fallbackClass: "shader-atmosphere-fallback--hero-light",
  },
  "cinema-dark": {
    colors: ["#06070a", "#0d1630", "#172448", "#3a2210", "#08090d"],
    distortion: 0.85,
    swirl: 0.48,
    grainMixer: 0.14,
    grainOverlay: 0.06,
    speed: 0.28,
    scale: 1.25,
    fallbackClass: "shader-atmosphere-fallback--cinema-dark",
  },
  "closing-dark": {
    colors: ["#090a0e", "#152347", "#4d2a11", "#1d1410", "#08090d"],
    distortion: 0.78,
    swirl: 0.55,
    grainMixer: 0.12,
    grainOverlay: 0.06,
    speed: 0.3,
    scale: 1.1,
    fallbackClass: "shader-atmosphere-fallback--cinema-dark",
  },
};

/**
 * GPU-accelerated WebGL mesh gradient backdrop using @paper-design/shaders.
 * Auto-pauses offscreen via ShaderMount, honors prefers-reduced-motion, and falls
 * back seamlessly to layered CSS gradients during SSR or when WebGL is unavailable.
 */
export function ShaderAtmosphere({ variant, className = "" }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const preset = SHADER_PRESETS[variant];

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const motion = window.matchMedia("(prefers-reduced-motion: no-preference)");
    let mount: ShaderMount | undefined;
    let disposed = false;

    const updateSpeed = () => {
      mount?.setSpeed(motion.matches ? preset.speed : 0);
    };
    motion.addEventListener("change", updateSpeed);

    void import("@paper-design/shaders")
      .then(({ ShaderMount, getShaderColorFromString, meshGradientFragmentShader }) => {
        if (disposed) return;
        const parsedColors = preset.colors.map((hex) => getShaderColorFromString(hex));
        mount = new ShaderMount(
          host,
          meshGradientFragmentShader,
          {
            u_colors: parsedColors,
            u_colorsCount: parsedColors.length,
            u_distortion: preset.distortion,
            u_swirl: preset.swirl,
            u_grainMixer: preset.grainMixer,
            u_grainOverlay: preset.grainOverlay,
            u_fit: 2,
            u_scale: preset.scale,
            u_rotation: 12,
            u_originX: 0.5,
            u_originY: 0.5,
            u_worldWidth: 0,
            u_worldHeight: 0,
            u_offsetX: 0,
            u_offsetY: 0,
          },
          undefined,
          0,
          0,
          1,
          1920 * 1080,
        );
        updateSpeed();
      })
      .catch(() => {
        mount?.dispose();
        mount = undefined;
        host.replaceChildren();
      });

    return () => {
      disposed = true;
      motion.removeEventListener("change", updateSpeed);
      mount?.dispose();
    };
  }, [preset]);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden ${preset.fallbackClass} ${className}`}
    >
      <div ref={hostRef} className="shader-atmosphere-canvas absolute inset-0 h-full w-full" />
    </div>
  );
}
