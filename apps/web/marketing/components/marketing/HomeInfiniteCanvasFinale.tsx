import { useGSAP } from "@gsap/react";
import {
  ArrowCounterClockwise,
  ArrowUpRight,
  SpeakerHigh,
  SpeakerSlash,
} from "@phosphor-icons/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useCallback, useEffect, useRef, useState } from "react";
import { CdnImage } from "@/components/common/cdn-image";
import { homeStudioStoryCopy, homeStudioStoryMedia } from "../../data/locales/home-studio-story";
import type { MarketingLocale } from "../../lib/i18n";
import { marketingAssetUrl } from "../../lib/marketing-assets";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger, useGSAP);
}

type Props = {
  locale: MarketingLocale;
  launchHref: string;
};

type NodeOffset = { x: number; y: number; z: number };

const CANVAS_DOCK_ITEMS = ["Select", "Reference", "Generate", "Decompose", "Video"] as const;

/** Desktop board geometry (px) used to aim the opening zoom at the launch film node. */
const SURFACE_SIZE = { width: 1320, height: 752 } as const;
const TVC_NODE = { left: 886, top: 418, width: 384 } as const;
// 8px padding + 16:9 video + caption row
const TVC_NODE_HEIGHT = 8 + (TVC_NODE.width - 16) * (9 / 16) + 28 + 8;
const OPENING_ZOOM = 1.8;
// Where the film sits in the board at the start: high enough to be visible as the board enters.
const OPENING_FOCUS = { x: SURFACE_SIZE.width / 2, y: 220 } as const;

export function HomeInfiniteCanvasFinale({ locale, launchHref }: Props) {
  const storyCopy = homeStudioStoryCopy[locale];
  const copy = storyCopy.canvasFinale;
  const filmAct = storyCopy.acts[4];
  const sectionRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const topZRef = useRef(12);
  const [offsets, setOffsets] = useState<Record<string, NodeOffset>>({});
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(true);

  const toggleSound = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    const nextMuted = !video.muted;
    video.muted = nextMuted;
    setIsMuted(nextMuted);
    if (!nextMuted) {
      void video.play().catch(() => {});
    }
  }, []);

  // Defer downloading and playing the 2.7 MB launch film until the finale nears the viewport.
  useEffect(() => {
    const section = sectionRef.current;
    const video = videoRef.current;
    if (!section || !video || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        const isVisible = entries.some((entry) => entry.isIntersecting);
        if (isVisible) {
          void video.play().catch(() => {});
          return;
        }
        video.pause();
      },
      { rootMargin: "300px 0px" },
    );

    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(min-width: 1024px) and (prefers-reduced-motion: no-preference)", () => {
        // Act 5 opens on the launch film, then the camera pulls back to the whole board.
        const filmCenterX = TVC_NODE.left + TVC_NODE.width / 2;
        const filmCenterY = TVC_NODE.top + TVC_NODE_HEIGHT / 2;
        gsap.fromTo(
          ".home-canvas-surface",
          {
            transformOrigin: "0 0",
            scale: OPENING_ZOOM,
            x: OPENING_FOCUS.x - OPENING_ZOOM * filmCenterX,
            y: OPENING_FOCUS.y - OPENING_ZOOM * filmCenterY,
          },
          {
            scale: 1,
            x: 0,
            y: 0,
            ease: "power1.inOut",
            scrollTrigger: {
              trigger: ".home-canvas-board-shell",
              start: "top 55%",
              end: "top 12%",
              scrub: 0.6,
              invalidateOnRefresh: true,
            },
          },
        );
      });
      return () => mm.revert();
    },
    { scope: sectionRef },
  );

  const handleNodePointerDown = useCallback(
    (nodeId: string) => (event: React.PointerEvent<HTMLDivElement>) => {
      if (event.button !== 0) return;
      const target = event.currentTarget;
      target.setPointerCapture(event.pointerId);
      const nextZ = ++topZRef.current;
      const current = offsets[nodeId] ?? { x: 0, y: 0, z: nextZ };
      const startX = event.clientX - current.x;
      const startY = event.clientY - current.y;

      setDraggingId(nodeId);
      setOffsets((prev) => ({
        ...prev,
        [nodeId]: { x: current.x, y: current.y, z: nextZ },
      }));

      const onMove = (moveEvent: PointerEvent) => {
        const nx = moveEvent.clientX - startX;
        const ny = moveEvent.clientY - startY;
        setOffsets((prev) => ({
          ...prev,
          [nodeId]: { x: nx, y: ny, z: nextZ },
        }));
      };

      const onUp = () => {
        setDraggingId(null);
        target.removeEventListener("pointermove", onMove);
        target.removeEventListener("pointerup", onUp);
        target.removeEventListener("pointercancel", onUp);
      };

      target.addEventListener("pointermove", onMove);
      target.addEventListener("pointerup", onUp);
      target.addEventListener("pointercancel", onUp);
    },
    [offsets],
  );

  const resetLayout = useCallback(() => {
    setOffsets({});
    topZRef.current = 12;
  }, []);

  const nodeStyle = (nodeId: string, left: number, top: number, width: number) => {
    const pos = offsets[nodeId];
    return {
      "--node-x": `${left}px`,
      "--node-y": `${top}px`,
      "--node-w": `${width}px`,
      "--node-tx": `${pos?.x ?? 0}px`,
      "--node-ty": `${pos?.y ?? 0}px`,
      zIndex: pos ? pos.z : undefined,
    } as React.CSSProperties;
  };

  return (
    <section
      id="canvas-finale"
      ref={sectionRef}
      data-testid="home-infinite-canvas-finale"
      className="mx-auto w-full max-w-[88rem] scroll-mt-20 px-4 pt-6 pb-20 md:px-6 lg:pb-24"
    >
      <div
        className="mb-7 flex flex-col justify-between gap-5 lg:flex-row lg:items-end"
        data-studio-act={filmAct.id}
      >
        <div className="max-w-[44rem] border-l-2 border-[hsl(var(--marketing-accent))] pl-6">
          <p className="inline-flex items-center gap-2 font-sans text-[11px] tracking-[0.12em] text-muted-foreground">
            <span className="font-mono font-semibold text-marketing-accent-strong">
              {filmAct.step}
            </span>
            <span aria-hidden="true">/</span>
            <span>{filmAct.label}</span>
          </p>
          <h2 className="home-display-heading mt-3 text-balance text-2xl leading-[1.24] text-foreground sm:text-[1.7rem]">
            {filmAct.title}
          </h2>
          <p className="mt-3.5 text-[15px] leading-7 text-muted-foreground">{filmAct.body}</p>
        </div>
        <div className="flex max-w-[24rem] flex-col items-start gap-4 lg:items-end lg:text-right">
          <p className="text-sm leading-6 text-muted-foreground">{copy.title}</p>
          <a
            href={launchHref}
            data-testid="studio-open-app"
            className="inline-flex items-center gap-1.5 rounded-full bg-foreground px-4 py-2 text-sm font-medium text-background transition-opacity hover:opacity-90"
          >
            <span>{storyCopy.openInCanvas}</span>
            <ArrowUpRight aria-hidden className="size-4" />
          </a>
        </div>
      </div>

      <div className="home-canvas-board-shell">
        {/* Infinite Canvas Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/7 bg-[#f9f8f5]/90 px-5 py-3 font-sans text-[11px] text-muted-foreground backdrop-blur-md">
          <div className="flex items-center gap-2.5">
            <span className="h-2 w-2 rounded-full bg-[hsl(var(--marketing-accent))]" />
            <strong className="font-sans text-xs font-semibold text-foreground">
              {copy.boardTitle}
            </strong>
            <span className="hidden sm:inline">{copy.boardMeta}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="hidden md:inline">{copy.dragHint}</span>
            <span className="hidden rounded-full border border-black/10 bg-white px-2.5 py-0.5 font-mono text-[10.5px] text-foreground lg:inline">
              68%
            </span>
            <button
              type="button"
              onClick={resetLayout}
              className="hidden items-center gap-1 rounded-full border border-black/12 bg-white px-3 py-1 font-sans text-[11px] font-medium text-foreground transition-colors hover:border-[hsl(var(--marketing-accent))] hover:text-marketing-accent-strong lg:inline-flex"
            >
              <ArrowCounterClockwise aria-hidden className="size-3" />
              <span>{copy.resetLabel}</span>
            </button>
          </div>
        </div>

        {/* Spatial Surface (the viewport clips the opening zoom) */}
        <div className="home-canvas-viewport">
          <div className="home-canvas-surface">
            {/* Spatial workflow connector wires */}
            <svg
              className="home-canvas-wires"
              viewBox="0 0 1320 752"
              fill="none"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path
                d="M 238 165 C 292 165, 298 165, 342 165"
                style={{ stroke: "hsl(var(--marketing-accent-stage) / 0.45)" }}
                strokeWidth="1.4"
                strokeDasharray="4 4"
              />
              <path
                d="M 738 165 C 786 165, 796 165, 836 165"
                stroke="rgba(20,20,22,0.18)"
                strokeWidth="1.3"
                strokeDasharray="4 4"
              />
              <path
                d="M 548 286 C 548 345, 970 328, 970 436"
                style={{ stroke: "hsl(var(--marketing-accent-stage) / 0.42)" }}
                strokeWidth="1.4"
                strokeDasharray="4 4"
              />
              <path
                d="M 1030 315 C 1030 375, 1030 390, 1030 436"
                stroke="rgba(20,20,22,0.18)"
                strokeWidth="1.3"
                strokeDasharray="4 4"
              />
              <path
                d="M 294 565 C 332 565, 344 565, 378 565"
                style={{ stroke: "hsl(var(--marketing-accent-stage) / 0.45)" }}
                strokeWidth="1.4"
                strokeDasharray="4 4"
              />
            </svg>

            {/* Spatial Cluster Frames */}
            <div
              className="home-canvas-group-frame"
              style={{ left: "28px", top: "46px", width: "292px", height: "276px" }}
            >
              <span className="home-canvas-group-label">{copy.clusters.input}</span>
            </div>
            <div
              className="home-canvas-group-frame"
              style={{ left: "344px", top: "46px", width: "472px", height: "276px" }}
            >
              <span className="home-canvas-group-label">{copy.clusters.compare}</span>
            </div>
            <div
              className="home-canvas-group-frame"
              style={{ left: "840px", top: "46px", width: "452px", height: "276px" }}
            >
              <span className="home-canvas-group-label">{copy.clusters.lookbook}</span>
            </div>
            <div
              className="home-canvas-group-frame"
              style={{ left: "28px", top: "374px", width: "812px", height: "312px" }}
            >
              <span className="home-canvas-group-label">{copy.clusters.layers}</span>
            </div>
            <div
              className="home-canvas-group-frame"
              style={{ left: "864px", top: "374px", width: "428px", height: "312px" }}
            >
              <span className="home-canvas-group-label">{copy.clusters.tvc}</span>
            </div>

            {/* CLUSTER 01: Prototype + Reference Card */}
            <div
              onPointerDown={handleNodePointerDown("proto")}
              style={nodeStyle("proto", 44, 68, 146)}
              className={`home-canvas-node ${draggingId === "proto" ? "is-dragging" : ""}`}
            >
              <div className="aspect-square overflow-hidden rounded-[9px]">
                <CdnImage
                  src={homeStudioStoryMedia.prototype}
                  alt={copy.nodes.proto.title}
                  className="h-full w-full object-cover"
                  loading="lazy"
                  width={512}
                  height={512}
                />
              </div>
              <div className="home-canvas-node-cap">
                <strong>{copy.nodes.proto.title}</strong>
                <span>{copy.nodes.proto.tag}</span>
              </div>
            </div>

            <div
              onPointerDown={handleNodePointerDown("ref")}
              style={nodeStyle("ref", 202, 76, 104)}
              className={`home-canvas-node ${draggingId === "ref" ? "is-dragging" : ""}`}
            >
              <div className="grid grid-cols-1 gap-1.5">
                <div className="aspect-4/3 overflow-hidden rounded-[7px]">
                  <CdnImage
                    src={homeStudioStoryMedia.refLight}
                    alt={copy.nodes.ref.title}
                    className="h-full w-full object-cover"
                    loading="lazy"
                    width={400}
                    height={300}
                  />
                </div>
                <div className="aspect-4/3 overflow-hidden rounded-[7px]">
                  <CdnImage
                    src={homeStudioStoryMedia.refMaterial}
                    alt={copy.nodes.ref.title}
                    className="h-full w-full object-cover"
                    loading="lazy"
                    width={400}
                    height={300}
                  />
                </div>
              </div>
              <div className="home-canvas-node-cap">
                <strong>{copy.nodes.ref.title}</strong>
                <span>{copy.nodes.ref.tag}</span>
              </div>
            </div>

            {/* CLUSTER 02: All 3 Model Explorations (Drafts + Selected) */}
            <div
              onPointerDown={handleNodePointerDown("stillA")}
              style={nodeStyle("stillA", 360, 80, 136)}
              className={`home-canvas-node is-draft ${draggingId === "stillA" ? "is-dragging" : ""}`}
            >
              <div className="aspect-square overflow-hidden rounded-[9px]">
                <CdnImage
                  src={homeStudioStoryMedia.compareBright}
                  alt={copy.nodes.stillA.title}
                  className="h-full w-full object-cover"
                  loading="lazy"
                  width={512}
                  height={512}
                />
              </div>
              <div className="home-canvas-node-cap">
                <strong>{copy.nodes.stillA.title}</strong>
                <span className="font-sans text-zinc-400">{copy.nodes.stillA.tag}</span>
              </div>
            </div>

            <div
              onPointerDown={handleNodePointerDown("stillB")}
              style={nodeStyle("stillB", 508, 66, 154)}
              className={`home-canvas-node is-selected ${draggingId === "stillB" ? "is-dragging" : ""}`}
            >
              <div className="aspect-square overflow-hidden rounded-[9px]">
                <CdnImage
                  src={homeStudioStoryMedia.compareDark}
                  alt={copy.nodes.stillB.title}
                  className="h-full w-full object-cover"
                  loading="lazy"
                  width={512}
                  height={512}
                />
              </div>
              <div className="home-canvas-node-cap">
                <strong>{copy.nodes.stillB.title}</strong>
                <span className="font-sans font-semibold text-marketing-accent-strong">
                  {copy.nodes.stillB.tag}
                </span>
              </div>
            </div>

            <div
              onPointerDown={handleNodePointerDown("stillC")}
              style={nodeStyle("stillC", 674, 84, 128)}
              className={`home-canvas-node is-draft ${draggingId === "stillC" ? "is-dragging" : ""}`}
            >
              <div className="aspect-square overflow-hidden rounded-[9px]">
                <CdnImage
                  src={homeStudioStoryMedia.compareConcrete}
                  alt={copy.nodes.stillC.title}
                  className="h-full w-full object-cover"
                  loading="lazy"
                  width={512}
                  height={512}
                />
              </div>
              <div className="home-canvas-node-cap">
                <strong>{copy.nodes.stillC.title}</strong>
                <span className="font-sans text-zinc-400">{copy.nodes.stillC.tag}</span>
              </div>
            </div>

            {/* CLUSTER 03: Lookbook Portraits */}
            <div
              onPointerDown={handleNodePointerDown("look1")}
              style={nodeStyle("look1", 856, 64, 136)}
              className={`home-canvas-node ${draggingId === "look1" ? "is-dragging" : ""}`}
            >
              <div className="aspect-3/4 overflow-hidden rounded-[9px]">
                <CdnImage
                  src={homeStudioStoryMedia.lookProfile}
                  alt={copy.nodes.look1.title}
                  className="h-full w-full object-cover"
                  loading="lazy"
                  width={480}
                  height={640}
                />
              </div>
              <div className="home-canvas-node-cap">
                <strong>{copy.nodes.look1.title}</strong>
                <span>{copy.nodes.look1.tag}</span>
              </div>
            </div>

            <div
              onPointerDown={handleNodePointerDown("look2")}
              style={nodeStyle("look2", 1004, 74, 132)}
              className={`home-canvas-node ${draggingId === "look2" ? "is-dragging" : ""}`}
            >
              <div className="aspect-3/4 overflow-hidden rounded-[9px]">
                <CdnImage
                  src={homeStudioStoryMedia.lookNeck}
                  alt={copy.nodes.look2.title}
                  className="h-full w-full object-cover"
                  loading="lazy"
                  width={480}
                  height={640}
                />
              </div>
              <div className="home-canvas-node-cap">
                <strong>{copy.nodes.look2.title}</strong>
                <span>{copy.nodes.look2.tag}</span>
              </div>
            </div>

            <div
              onPointerDown={handleNodePointerDown("look3")}
              style={nodeStyle("look3", 1148, 66, 130)}
              className={`home-canvas-node ${draggingId === "look3" ? "is-dragging" : ""}`}
            >
              <div className="aspect-3/4 overflow-hidden rounded-[9px]">
                <CdnImage
                  src={homeStudioStoryMedia.lookFront}
                  alt={copy.nodes.look3.title}
                  className="h-full w-full object-cover"
                  loading="lazy"
                  width={480}
                  height={640}
                />
              </div>
              <div className="home-canvas-node-cap">
                <strong>{copy.nodes.look3.title}</strong>
                <span>{copy.nodes.look3.tag}</span>
              </div>
            </div>

            {/* CLUSTER 04: Multi-Object Source + 5 Separated Layers */}
            <div
              onPointerDown={handleNodePointerDown("sceneFull")}
              style={nodeStyle("sceneFull", 44, 428, 250)}
              className={`home-canvas-node ${draggingId === "sceneFull" ? "is-dragging" : ""}`}
            >
              <div className="aspect-video overflow-hidden rounded-[9px]">
                <CdnImage
                  src={homeStudioStoryMedia.layerScene}
                  alt={copy.nodes.sceneFull.title}
                  className="h-full w-full object-cover"
                  loading="lazy"
                  width={688}
                  height={384}
                />
              </div>
              <div className="home-canvas-node-cap">
                <strong>{copy.nodes.sceneFull.title}</strong>
                <span>{copy.nodes.sceneFull.tag}</span>
              </div>
            </div>

            <div
              onPointerDown={handleNodePointerDown("layerDesk")}
              style={nodeStyle("layerDesk", 332, 398, 154)}
              className={`home-canvas-node ${draggingId === "layerDesk" ? "is-dragging" : ""}`}
            >
              <div className="aspect-video overflow-hidden rounded-[9px]">
                <CdnImage
                  src={homeStudioStoryMedia.layerDeskBg}
                  alt={copy.nodes.layerDesk.title}
                  className="h-full w-full object-cover"
                  loading="lazy"
                  width={688}
                  height={384}
                />
              </div>
              <div className="home-canvas-node-cap">
                <strong>{copy.nodes.layerDesk.title}</strong>
                <span>{copy.nodes.layerDesk.tag}</span>
              </div>
            </div>

            <div
              onPointerDown={handleNodePointerDown("layerMono")}
              style={nodeStyle("layerMono", 500, 398, 154)}
              className={`home-canvas-node is-selected ${draggingId === "layerMono" ? "is-dragging" : ""}`}
            >
              <div className="home-canvas-alpha-checker aspect-video overflow-hidden rounded-[9px]">
                <CdnImage
                  src={homeStudioStoryMedia.layerMono}
                  alt={copy.nodes.layerMono.title}
                  className="h-full w-full object-cover"
                  loading="lazy"
                  width={688}
                  height={384}
                />
              </div>
              <div className="home-canvas-node-cap">
                <strong>{copy.nodes.layerMono.title}</strong>
                <span className="font-semibold text-marketing-accent-strong">
                  {copy.nodes.layerMono.tag}
                </span>
              </div>
            </div>

            <div
              onPointerDown={handleNodePointerDown("layerHifi")}
              style={nodeStyle("layerHifi", 668, 398, 154)}
              className={`home-canvas-node ${draggingId === "layerHifi" ? "is-dragging" : ""}`}
            >
              <div className="home-canvas-alpha-checker aspect-video overflow-hidden rounded-[9px]">
                <CdnImage
                  src={homeStudioStoryMedia.layerPlayer}
                  alt={copy.nodes.layerHifi.title}
                  className="h-full w-full object-cover"
                  loading="lazy"
                  width={688}
                  height={384}
                />
              </div>
              <div className="home-canvas-node-cap">
                <strong>{copy.nodes.layerHifi.title}</strong>
                <span>{copy.nodes.layerHifi.tag}</span>
              </div>
            </div>

            <div
              onPointerDown={handleNodePointerDown("layerCoffee")}
              style={nodeStyle("layerCoffee", 410, 538, 154)}
              className={`home-canvas-node ${draggingId === "layerCoffee" ? "is-dragging" : ""}`}
            >
              <div className="home-canvas-alpha-checker aspect-video overflow-hidden rounded-[9px]">
                <CdnImage
                  src={homeStudioStoryMedia.layerEspresso}
                  alt={copy.nodes.layerCoffee.title}
                  className="h-full w-full object-cover"
                  loading="lazy"
                  width={688}
                  height={384}
                />
              </div>
              <div className="home-canvas-node-cap">
                <strong>{copy.nodes.layerCoffee.title}</strong>
                <span>{copy.nodes.layerCoffee.tag}</span>
              </div>
            </div>

            <div
              onPointerDown={handleNodePointerDown("layerBook")}
              style={nodeStyle("layerBook", 586, 538, 154)}
              className={`home-canvas-node ${draggingId === "layerBook" ? "is-dragging" : ""}`}
            >
              <div className="home-canvas-alpha-checker aspect-video overflow-hidden rounded-[9px]">
                <CdnImage
                  src={homeStudioStoryMedia.layerNotebook}
                  alt={copy.nodes.layerBook.title}
                  className="h-full w-full object-cover"
                  loading="lazy"
                  width={688}
                  height={384}
                />
              </div>
              <div className="home-canvas-node-cap">
                <strong>{copy.nodes.layerBook.title}</strong>
                <span>{copy.nodes.layerBook.tag}</span>
              </div>
            </div>

            {/* CLUSTER 05: Live 15s TVC Node */}
            <div
              onPointerDown={handleNodePointerDown("tvcFinal")}
              style={nodeStyle("tvcFinal", 886, 418, 384)}
              className={`home-canvas-node is-selected col-span-2 ${draggingId === "tvcFinal" ? "is-dragging" : ""}`}
            >
              <div className="relative aspect-video overflow-hidden rounded-[9px] bg-[#0a0b0d]">
                <video
                  ref={videoRef}
                  src={marketingAssetUrl(homeStudioStoryMedia.launchTvc)}
                  poster={marketingAssetUrl(homeStudioStoryMedia.compareDark)}
                  className="h-full w-full object-cover"
                  loop
                  muted
                  playsInline
                  preload="none"
                />
                <span className="pointer-events-none absolute top-2 left-2 inline-flex items-center gap-1.5 rounded-full border border-white/14 bg-[#0a0b0d]/80 px-2.5 py-0.5 font-mono text-[10.5px] text-zinc-200 backdrop-blur-md">
                  <span className="h-1.5 w-1.5 rounded-full bg-[hsl(var(--marketing-accent-stage))]" />
                  {storyCopy.motionBadge}
                </span>
                <button
                  type="button"
                  onClick={toggleSound}
                  // Keep the click on the button instead of starting a node drag.
                  onPointerDown={(event) => event.stopPropagation()}
                  aria-pressed={!isMuted}
                  className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-full border border-white/18 bg-[#0a0b0d]/82 px-2.5 py-0.5 font-sans text-[10.5px] text-zinc-100 backdrop-blur-md transition-colors hover:border-[hsl(var(--marketing-accent-stage))]/70 hover:bg-[hsl(var(--marketing-accent-stage))]/25"
                >
                  {isMuted ? (
                    <SpeakerSlash aria-hidden className="size-3" />
                  ) : (
                    <SpeakerHigh aria-hidden className="size-3" />
                  )}
                  <span>{isMuted ? storyCopy.soundOn : storyCopy.soundOff}</span>
                </button>
              </div>
              <div className="home-canvas-node-cap">
                <strong>{copy.nodes.tvcFinal.title}</strong>
                <span className="font-semibold text-marketing-accent-strong">
                  {copy.nodes.tvcFinal.tag}
                </span>
              </div>
            </div>

            {/* Floating Minimal Studio Dock */}
            <div className="home-canvas-dock" aria-hidden="true">
              {CANVAS_DOCK_ITEMS.map((item, idx) => (
                <span
                  key={item}
                  className={`rounded-full px-2.5 py-1 font-sans text-[10.5px] ${
                    idx === 0 ? "bg-white/12 text-white" : "text-zinc-400"
                  }`}
                >
                  {item}
                </span>
              ))}
              <span className="h-3.5 w-px bg-white/16" />
              <span className="px-2 font-sans text-[10.5px] text-[hsl(var(--marketing-accent-stage-soft))]">
                {copy.dockNote}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
