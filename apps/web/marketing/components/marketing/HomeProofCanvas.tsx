import {
  ArrowsClockwiseIcon,
  CopyIcon,
  CornersOutIcon,
  CropIcon,
  ExportIcon,
  FloppyDiskIcon,
  FrameCornersIcon,
  SelectionForegroundIcon,
  SelectionIcon,
  StackSimpleIcon,
} from "@phosphor-icons/react";
import { useRef, useState } from "react";
import { OptimizedCdnImage } from "@/components/common/optimized-cdn-image";
import type { HomeProofTile } from "../../data/home-proof-tiles";
import type { MarketingLocale } from "../../lib/i18n";

type CanvasTile = HomeProofTile & {
  alt: string;
  href: string;
  linkLabel: string;
};

type Props = {
  locale: MarketingLocale;
  tiles: CanvasTile[];
};

const labels = {
  en: {
    duplicate: "Duplicate",
    export: "Export",
    save: "Save to Assets",
    remix: "Remix",
    annotate: "Annotate & edit",
    crop: "Crop",
    expand: "Expand",
    decompose: "Decompose",
    removeBackground: "Remove Background",
    upscale: "HD Restore",
  },
  "zh-CN": {
    duplicate: "复制",
    export: "导出",
    save: "保存到资产",
    remix: "Remix",
    annotate: "标注重绘",
    crop: "裁剪",
    expand: "扩图",
    decompose: "拆图层",
    removeBackground: "移除背景",
    upscale: "图片高清修复",
  },
  ja: {
    duplicate: "複製",
    export: "書き出す",
    save: "アセットに保存",
    remix: "Remix",
    annotate: "注釈して編集",
    crop: "トリミング",
    expand: "拡張",
    decompose: "レイヤー分解",
    removeBackground: "背景を削除",
    upscale: "画像高画質化",
  },
  ko: {
    duplicate: "복제",
    export: "내보내기",
    save: "에셋에 저장",
    remix: "Remix",
    annotate: "주석 편집",
    crop: "자르기",
    expand: "확장",
    decompose: "레이어 분리",
    removeBackground: "배경 제거",
    upscale: "이미지 고화질 복원",
  },
} satisfies Record<MarketingLocale, Record<string, string>>;

const toolbarItems = [
  ["duplicate", CopyIcon],
  ["export", ExportIcon],
  ["save", FloppyDiskIcon],
  ["remix", ArrowsClockwiseIcon],
  ["annotate", SelectionIcon],
  ["crop", CropIcon],
  ["expand", FrameCornersIcon],
  ["decompose", StackSimpleIcon],
  ["removeBackground", SelectionForegroundIcon],
  ["upscale", CornersOutIcon],
] as const;

export function HomeProofCanvas({ locale, tiles }: Props) {
  const [selectedIndex, setSelectedIndex] = useState(6);
  const [positions, setPositions] = useState<Record<number, { x: number; y: number }>>({});
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);
  const suppressClick = useRef(false);
  const copy = labels[locale];

  return (
    <div className="home-proof-stage-viewport overflow-hidden" data-testid="home-proof-stage">
      <div className="home-proof-stage">
        {tiles.map((tile, index) => {
          const selected = selectedIndex === index;
          const position = positions[index] ?? { x: 0, y: 0 };
          const left = Number.parseFloat(tile.left);
          const toolbarAlign = left < 30 ? "start" : left > 60 ? "end" : "center";

          return (
            <div
              className="home-proof-card-wrap"
              data-selected={selected ? "true" : undefined}
              data-dragging={draggingIndex === index ? "true" : undefined}
              key={tile.src}
              style={{
                width: tile.w,
                top: tile.top,
                left: tile.left,
                zIndex: selected ? 30 : tile.z,
                transform: `translate3d(${position.x}px, ${position.y}px, 0)`,
              }}
              onPointerDown={(event) => {
                if (event.button !== 0) return;
                event.preventDefault();
                setSelectedIndex(index);
                setDraggingIndex(index);
                const node = event.currentTarget;
                const pointerId = event.pointerId;
                const startX = event.clientX;
                const startY = event.clientY;
                let x = position.x;
                let y = position.y;
                let moved = false;
                const listeners = new AbortController();

                const move = (pointerEvent: PointerEvent) => {
                  if (pointerEvent.pointerId !== pointerId) return;
                  const deltaX = pointerEvent.clientX - startX;
                  const deltaY = pointerEvent.clientY - startY;
                  if (Math.abs(deltaX) + Math.abs(deltaY) > 4) moved = true;
                  if (!moved) return;
                  x = position.x + deltaX;
                  y = position.y + deltaY;
                  node.style.transform = `translate3d(${x}px, ${y}px, 0)`;
                };

                const end = (pointerEvent: PointerEvent) => {
                  if (pointerEvent.pointerId !== pointerId) return;
                  listeners.abort();
                  suppressClick.current = moved;
                  if (moved) {
                    setPositions((previous) => ({ ...previous, [index]: { x, y } }));
                  }
                  setDraggingIndex(null);
                  window.setTimeout(() => {
                    suppressClick.current = false;
                  }, 0);
                };

                window.addEventListener("pointermove", move, { signal: listeners.signal });
                window.addEventListener("pointerup", end, { signal: listeners.signal });
                window.addEventListener("pointercancel", end, { signal: listeners.signal });
              }}
            >
              {selected ? (
                <div
                  className="home-proof-toolbar"
                  data-align={toolbarAlign}
                  data-testid="home-proof-toolbar"
                  onPointerDown={(event) => event.stopPropagation()}
                >
                  {toolbarItems.map(([key, Icon], itemIndex) => (
                    <span className="contents" key={key}>
                      {itemIndex === 3 || itemIndex === 7 ? (
                        <span className="home-proof-toolbar-divider" aria-hidden="true" />
                      ) : null}
                      <button
                        type="button"
                        data-toolbar-action={key}
                        className="home-proof-toolbar-button"
                        aria-label={copy[key]}
                        title={copy[key]}
                        onClick={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                        }}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="home-proof-toolbar-label">{copy[key]}</span>
                      </button>
                    </span>
                  ))}
                </div>
              ) : null}

              <article
                className="home-proof-card overflow-hidden rounded-2xl"
                data-home-proof-card
                data-selected={selected ? "true" : undefined}
                style={{
                  transform: `rotate(${tile.rot}) scale(${draggingIndex === index ? 1.03 : 1})`,
                }}
              >
                <a
                  className="block"
                  href={tile.href}
                  aria-label={tile.linkLabel}
                  aria-current={selected ? "true" : undefined}
                  onClick={(event) => {
                    event.preventDefault();
                    if (suppressClick.current) return;
                    setSelectedIndex(index);
                  }}
                >
                  <OptimizedCdnImage
                    preset="previewCard"
                    className="w-full select-none object-cover"
                    style={{ aspectRatio: tile.aspect }}
                    src={tile.src}
                    alt={tile.alt}
                    width="1536"
                    height="1024"
                    loading={index < 4 ? "eager" : "lazy"}
                    draggable={false}
                  />
                </a>
              </article>
            </div>
          );
        })}
      </div>
    </div>
  );
}
