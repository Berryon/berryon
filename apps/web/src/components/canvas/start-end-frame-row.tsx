import {
  CursorClickIcon,
  LockSimpleIcon,
  PlusIcon,
  SwapIcon,
  UploadSimpleIcon,
  XIcon,
} from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { OptimizedCdnImage } from "@/components/common/optimized-cdn-image";
import type { RefImage } from "./reference-image-row";

interface StartEndFrameRowProps {
  refs: RefImage[];
  onRemove: (id: string) => void;
  onUpload: (slotIndex: number) => void;
  onPickFromCanvas: (slotIndex: number) => void;
  onSwap: () => void;
}

export function StartEndFrameRow({
  refs,
  onRemove,
  onUpload,
  onPickFromCanvas,
  onSwap,
}: StartEndFrameRowProps) {
  const { t } = useTranslation("canvas");
  const canSwap = refs.length >= 2;

  return (
    <div className="relative flex items-center gap-2 px-3.5 py-1.5">
      <FrameSlot
        slotIndex={0}
        label={t("actionBar.startFrame")}
        refImage={refs[0]}
        onRemove={onRemove}
        onUpload={onUpload}
        onPickFromCanvas={onPickFromCanvas}
      />
      <button
        type="button"
        onClick={onSwap}
        disabled={!canSwap}
        title={t("actionBar.swapStartEndFrames")}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border/70 bg-muted/55 text-muted-foreground transition-colors hover:bg-accent/85 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
      >
        <SwapIcon className="h-4 w-4" />
      </button>
      <FrameSlot
        slotIndex={1}
        label={t("actionBar.endFrame")}
        refImage={refs[1]}
        onRemove={onRemove}
        onUpload={onUpload}
        onPickFromCanvas={onPickFromCanvas}
      />
    </div>
  );
}

interface FrameSlotProps {
  slotIndex: number;
  label: string;
  refImage: RefImage | undefined;
  onRemove: (id: string) => void;
  onUpload: (slotIndex: number) => void;
  onPickFromCanvas: (slotIndex: number) => void;
}

function FrameSlot({
  slotIndex,
  label,
  refImage,
  onRemove,
  onUpload,
  onPickFromCanvas,
}: FrameSlotProps) {
  const { t } = useTranslation("canvas");
  const [showMenu, setShowMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="relative flex h-[76px] w-[72px] shrink-0 flex-col items-center gap-1 rounded-[9px] border border-border/70 bg-muted/35 p-1.5">
      <span className="text-[10px] font-medium text-muted-foreground">{label}</span>
      {refImage ? (
        <div className="group relative h-10 w-10">
          <div className="h-full w-full overflow-hidden rounded-[7px] bg-accent">
            <OptimizedCdnImage
              src={refImage.src}
              preset="thumb"
              alt=""
              draggable={false}
              className="h-full w-full object-cover"
              loading="lazy"
              decoding="async"
            />
          </div>
          {refImage.locked ? (
            <span
              className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-muted text-muted-foreground"
              title={t("unifiedBar.lockedRef")}
            >
              <LockSimpleIcon className="h-2.5 w-2.5" weight="fill" />
            </span>
          ) : (
            <button
              type="button"
              onClick={() => onRemove(refImage.id)}
              className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-destructive text-destructive-foreground opacity-0 transition-opacity group-hover:opacity-100"
              title={t("unifiedBar.removeRef")}
            >
              <XIcon className="h-2.5 w-2.5" />
            </button>
          )}
        </div>
      ) : (
        <div
          className="relative"
          ref={menuRef}
          data-canvas-shortcuts={showMenu ? "off" : undefined}
        >
          <button
            type="button"
            onClick={() => setShowMenu(!showMenu)}
            className="flex h-10 w-10 items-center justify-center rounded-[7px] border border-dashed border-border/80 text-muted-foreground transition-colors hover:border-border hover:bg-accent/60 hover:text-foreground"
            title={t("unifiedBar.addRef")}
          >
            <PlusIcon className="h-4 w-4" />
          </button>
          {showMenu && (
            <div className="absolute left-0 top-full z-50 mt-2 w-44 rounded-[10px] border border-border/80 bg-popover/75 p-1 backdrop-blur-md">
              <button
                type="button"
                onClick={() => {
                  onUpload(slotIndex);
                  setShowMenu(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-[7px] px-3 py-2 text-xs text-muted-foreground transition-colors hover:bg-accent/85 hover:text-foreground"
              >
                <UploadSimpleIcon className="h-4 w-4" />
                <span>{t("unifiedBar.uploadImage")}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onPickFromCanvas(slotIndex);
                  setShowMenu(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-[7px] px-3 py-2 text-xs text-muted-foreground transition-colors hover:bg-accent/85 hover:text-foreground"
              >
                <CursorClickIcon className="h-4 w-4" />
                <span>{t("unifiedBar.pickFromCanvas")}</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
