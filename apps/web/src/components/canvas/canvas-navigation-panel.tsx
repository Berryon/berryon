import { CursorIcon, HandIcon, MapTrifoldIcon, MinusIcon, PlusIcon } from "@phosphor-icons/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { DefaultMinimap, PORTRAIT_BREAKPOINT, useBreakpoint, useEditor, useValue } from "tldraw";

const ZOOM_STEP = 1.08;
const MIN_ZOOM = 0.1;
const MAX_ZOOM = 8;
const ZOOM_PRESETS = [25, 50, 75, 100, 150, 200];

type OpenPanel = "minimap" | "zoom" | null;

function NavButton({
  title,
  active,
  onClick,
  children,
}: {
  title: string;
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={title}
      title={title}
      onClick={onClick}
      className={[
        "flex h-7 w-7 items-center justify-center rounded-full text-white/72 transition-colors",
        active ? "bg-white/[0.06] text-white" : "hover:bg-white/[0.05] hover:text-white",
      ].join(" ")}
    >
      {children}
    </button>
  );
}

export function CanvasNavigationPanel() {
  const editor = useEditor();
  const breakpoint = useBreakpoint();
  const currentTool = useValue("currentTool", () => editor.getCurrentToolId(), [editor]);
  const zoom = useValue("zoom", () => editor.getZoomLevel(), [editor]);
  const [openPanel, setOpenPanel] = useState<OpenPanel>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const isHandMode = currentTool === "hand";
  const zoomPercent = `${Math.round(zoom * 100)}%`;
  const modeLabel = useMemo(() => (isHandMode ? "切换到选择模式" : "切换到拖动模式"), [isHandMode]);

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpenPanel(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenPanel(null);
      }
    };

    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const setZoomPercentValue = (percent: number) => {
    const targetZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, percent / 100));
    editor.zoomToBounds(editor.getViewportPageBounds(), {
      targetZoom,
      animation: { duration: 180 },
    });
    setOpenPanel(null);
  };

  const stepZoom = (direction: "in" | "out") => {
    const nextZoom =
      direction === "in"
        ? Math.min(MAX_ZOOM, zoom * ZOOM_STEP)
        : Math.max(MIN_ZOOM, zoom / ZOOM_STEP);

    editor.zoomToBounds(editor.getViewportPageBounds(), {
      targetZoom: nextZoom,
      animation: { duration: 180 },
    });
  };

  const zoomToSelection = () => {
    const bounds = editor.getSelectionPageBounds();
    if (!bounds) return;
    editor.zoomToBounds(bounds, { animation: { duration: 220 } });
    setOpenPanel(null);
  };

  const zoomToContent = () => {
    const bounds = editor.getCurrentPageBounds();
    if (!bounds) return;
    editor.zoomToBounds(bounds, { animation: { duration: 220 } });
    setOpenPanel(null);
  };

  if (breakpoint < PORTRAIT_BREAKPOINT.MOBILE) {
    return null;
  }

  return (
    <div ref={rootRef} className="pointer-events-auto absolute bottom-3 left-2 z-[260]">
      {breakpoint >= PORTRAIT_BREAKPOINT.TABLET && openPanel === "minimap" ? (
        <div className="absolute bottom-[calc(100%+8px)] left-0 rounded-[14px] border border-white/10 bg-[#1c1c1e] p-1.5 shadow-[0_18px_40px_rgba(0,0,0,0.5)]">
          <div className="[&_.tlui-minimap]:!m-0 [&_.tlui-minimap]:!h-[96px] [&_.tlui-minimap]:!min-h-[96px] [&_.tlui-minimap]:!w-[142px] [&_.tlui-minimap__canvas]:!h-full [&_.tlui-minimap__canvas]:!w-full">
            <DefaultMinimap />
          </div>
        </div>
      ) : null}

      {openPanel === "zoom" ? (
        <div className="absolute bottom-[calc(100%+8px)] left-[44px] min-w-[116px] rounded-[14px] border border-white/10 bg-[#1c1c1e] p-1.5 shadow-[0_18px_40px_rgba(0,0,0,0.5)]">
          <div className="space-y-0.5">
            {ZOOM_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setZoomPercentValue(preset)}
                className="flex h-7 w-full items-center rounded-[8px] px-2 text-left text-[12px] text-white/76 transition-colors hover:bg-white/[0.05] hover:text-white"
              >
                {preset}%
              </button>
            ))}
            <div className="my-1 h-px bg-white/8" />
            <button
              type="button"
              onClick={zoomToSelection}
              className="flex h-7 w-full items-center rounded-[8px] px-2 text-left text-[12px] text-white/76 transition-colors hover:bg-white/[0.05] hover:text-white"
            >
              适配选中
            </button>
            <button
              type="button"
              onClick={zoomToContent}
              className="flex h-7 w-full items-center rounded-[8px] px-2 text-left text-[12px] text-white/76 transition-colors hover:bg-white/[0.05] hover:text-white"
            >
              适配全部
            </button>
          </div>
        </div>
      ) : null}

      <div className="flex h-9 items-center gap-0.5 rounded-full border border-white/10 bg-[#1c1c1e] px-1.5 shadow-[0_18px_40px_rgba(0,0,0,0.5)]">
        <NavButton
          title={openPanel === "minimap" ? "收起地图" : "打开地图"}
          active={openPanel === "minimap"}
          onClick={() => setOpenPanel((value) => (value === "minimap" ? null : "minimap"))}
        >
          <MapTrifoldIcon size={18} weight="regular" />
        </NavButton>
        <span className="mx-0.5 h-3.5 w-px bg-white/10" aria-hidden="true" />
        <NavButton title="缩小" onClick={() => stepZoom("out")}>
          <MinusIcon size={18} weight="regular" />
        </NavButton>
        <button
          type="button"
          title="缩放选项"
          onClick={() => setOpenPanel((value) => (value === "zoom" ? null : "zoom"))}
          className="flex h-7 min-w-[42px] items-center justify-center rounded-full px-2 text-[12px] font-medium text-white/88 transition-colors hover:bg-white/[0.05]"
        >
          {zoomPercent}
        </button>
        <NavButton title="放大" onClick={() => stepZoom("in")}>
          <PlusIcon size={18} weight="regular" />
        </NavButton>
        <span className="mx-0.5 h-3.5 w-px bg-white/10" aria-hidden="true" />
        <NavButton
          title={modeLabel}
          active={isHandMode}
          onClick={() => editor.setCurrentTool(isHandMode ? "select" : "hand")}
        >
          {isHandMode ? (
            <HandIcon size={18} weight="regular" />
          ) : (
            <CursorIcon size={18} weight="regular" />
          )}
        </NavButton>
      </div>
    </div>
  );
}
