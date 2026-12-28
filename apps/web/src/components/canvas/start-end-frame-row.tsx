import {
  CursorClickIcon,
  LockSimpleIcon,
  PlusIcon,
  SwapIcon,
  UploadSimpleIcon,
  XIcon,
} from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ReferenceThumbnail, type RefImage } from "./reference-image-row";

interface StartEndFrameRowProps {
  refs: RefImage[];
  onRemove: (id: string) => void;
  onUpload: (slotIndex: number) => void;
  onPickFromCanvas: (slotIndex: number) => void;
  onSwap: () => void;
  disabled?: boolean;
  requireStartFirst?: boolean;
}

export function StartEndFrameRow({
  refs,
  onRemove,
  onUpload,
  onPickFromCanvas,
  onSwap,
  disabled = false,
  requireStartFirst = false,
}: StartEndFrameRowProps) {
  const { t } = useTranslation("canvas");
  const canSwap = !disabled && refs.length >= 2;

  return (
    <div className="relative flex items-center gap-2 px-3.5 py-1.5">
      <FrameSlot
        slotIndex={0}
        label={t("actionBar.startFrame")}
        disabled={disabled}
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
        disabled={disabled || (requireStartFirst && refs.length === 0)}
        refImage={refs[1]}
        onRemove={onRemove}
        onUpload={onUpload}
        onPickFromCanvas={onPickFromCanvas}
      />
    </div>
  );
}

interface FrameSlotProps {
  disabled: boolean;
  slotIndex: number;
  label: string;
  refImage: RefImage | undefined;
  onRemove: (id: string) => void;
  onUpload: (slotIndex: number) => void;
  onPickFromCanvas: (slotIndex: number) => void;
}

function FrameSlot({
  disabled,
  slotIndex,
  label,
  refImage,
  onRemove,
  onUpload,
  onPickFromCanvas,
}: FrameSlotProps) {
  const { t } = useTranslation("canvas");

  return (
    <div className="relative flex h-[76px] w-[72px] shrink-0 flex-col items-center gap-1 rounded-[9px] border border-border/70 bg-muted/35 p-1.5">
      <span className="text-[10px] font-medium text-muted-foreground">{label}</span>
      {refImage ? (
        <div className="group relative h-10 w-10">
          <div className="h-full w-full overflow-hidden rounded-[7px] bg-accent">
            <ReferenceThumbnail reference={refImage} />
          </div>
          {refImage.locked ? (
            <span
              className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-muted text-muted-foreground"
              title={t("unifiedBar.lockedRef")}
            >
              <LockSimpleIcon className="h-2.5 w-2.5" weight="fill" />
            </span>
          ) : disabled ? null : (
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
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              disabled={disabled}
              className="flex h-10 w-10 items-center justify-center rounded-[7px] border border-dashed border-border/80 text-muted-foreground transition-colors hover:border-border hover:bg-accent/60 hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
              title={t("unifiedBar.addRef")}
            >
              <PlusIcon className="h-4 w-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="start"
            side="bottom"
            sideOffset={8}
            className="z-260 w-44 rounded-[10px] border-border/80 bg-popover/85 p-1 backdrop-blur-md"
          >
            <DropdownMenuItem
              onSelect={() => onUpload(slotIndex)}
              className="gap-2.5 rounded-[7px] px-3 py-2 text-xs text-muted-foreground focus:bg-accent/85 focus:text-foreground"
            >
              <UploadSimpleIcon className="h-4 w-4" />
              <span>{t("unifiedBar.uploadImage")}</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => onPickFromCanvas(slotIndex)}
              className="gap-2.5 rounded-[7px] px-3 py-2 text-xs text-muted-foreground focus:bg-accent/85 focus:text-foreground"
            >
              <CursorClickIcon className="h-4 w-4" />
              <span>{t("unifiedBar.pickFromCanvas")}</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}
