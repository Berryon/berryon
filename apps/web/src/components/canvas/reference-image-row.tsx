import { OptimizedCdnImage } from "@/components/common/optimized-cdn-image";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  CursorClickIcon,
  LockSimpleIcon,
  PlusIcon,
  SpinnerGapIcon,
  UploadSimpleIcon,
  XIcon,
} from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import type { RefImage } from "./reference-image-stack";

export type { RefImage } from "./reference-image-stack";

interface ReferenceImageRowProps {
  refs: RefImage[];
  onRemove: (id: string) => void;
  onUpload: () => void;
  onPickFromCanvas: () => void;
  maxRefs?: number;
  empty?: boolean;
  limitLabel?: string;
  hideAddWhenFull?: boolean;
}

export function ReferenceImageRow({
  refs,
  onRemove,
  onUpload,
  onPickFromCanvas,
  maxRefs,
  empty = false,
  limitLabel,
  hideAddWhenFull = false,
}: ReferenceImageRowProps) {
  const { t } = useTranslation("canvas");
  const canAdd = maxRefs === undefined || refs.length < maxRefs;

  if (refs.length === 0 && !empty) return null;

  return (
    <div className="relative flex items-center gap-2.5 px-3.5 py-1.5">
      {refs.length > 0 && (
        <div className="-my-1 flex min-w-0 items-center gap-2.5 overflow-x-auto py-1">
          {refs.map((ref) => {
            const isUploading = ref.status === "uploading";
            return (
              <div key={ref.id} className="group relative h-10 w-10 flex-shrink-0">
                <div className="h-full w-full overflow-hidden rounded-[7px] bg-accent">
                  <OptimizedCdnImage
                    src={ref.src}
                    preset="thumb"
                    alt=""
                    draggable={false}
                    className="h-full w-full object-cover"
                    loading="lazy"
                    decoding="async"
                  />
                </div>
                {isUploading ? (
                  <span
                    className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-muted text-muted-foreground"
                    title={t("unifiedBar.uploadingRef")}
                  >
                    <SpinnerGapIcon className="h-2.5 w-2.5 animate-spin" />
                  </span>
                ) : ref.locked ? (
                  <span
                    className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-muted text-muted-foreground"
                    title={t("unifiedBar.lockedRef")}
                  >
                    <LockSimpleIcon className="h-2.5 w-2.5" weight="fill" />
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onRemove(ref.id)}
                    className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-destructive text-destructive-foreground opacity-0 transition-opacity group-hover:opacity-100"
                    title={t("unifiedBar.removeRef")}
                  >
                    <XIcon className="h-2.5 w-2.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {canAdd ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-[7px] border border-dashed border-border/80 text-muted-foreground transition-colors hover:border-border hover:bg-accent/60 hover:text-foreground"
              title={t("unifiedBar.addRef")}
            >
              <PlusIcon className="h-4 w-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="start"
            side="bottom"
            sideOffset={8}
            collisionPadding={16}
            className="z-[300] w-44 rounded-[10px] bg-popover/75 p-1 backdrop-blur-md"
          >
            <DropdownMenuItem
              onSelect={onUpload}
              className="gap-2.5 rounded-[7px] px-3 py-2 text-xs text-muted-foreground hover:bg-accent/85 hover:text-foreground"
            >
              <UploadSimpleIcon className="h-4 w-4" />
              <span>{t("unifiedBar.uploadImage")}</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={onPickFromCanvas}
              className="gap-2.5 rounded-[7px] px-3 py-2 text-xs text-muted-foreground hover:bg-accent/85 hover:text-foreground"
            >
              <CursorClickIcon className="h-4 w-4" />
              <span>{t("unifiedBar.pickFromCanvas")}</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : hideAddWhenFull ? null : (
        <button
          type="button"
          disabled
          className="flex h-10 w-10 flex-shrink-0 cursor-not-allowed items-center justify-center rounded-[7px] border border-dashed border-border/60 text-muted-foreground/50"
          title={limitLabel ?? t("unifiedBar.addRef")}
        >
          <PlusIcon className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
