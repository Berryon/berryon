import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  horizontalListSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  CursorClickIcon,
  ImageIcon,
  LockSimpleIcon,
  PlusIcon,
  UploadSimpleIcon,
  VideoCameraIcon,
  WaveformIcon,
  XIcon,
} from "@phosphor-icons/react";
import type { ComponentProps } from "react";
import { useTranslation } from "react-i18next";
import { BerryOrbit } from "@/components/common/berryon-loader";
import { OptimizedCdnImage } from "@/components/common/optimized-cdn-image";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { RefImage } from "./reference-image-stack";

export type { RefImage } from "./reference-image-stack";

const MEDIA_ICONS = { image: ImageIcon, video: VideoCameraIcon, audio: WaveformIcon } as const;

export function ReferenceThumbnail({ reference }: { reference: RefImage }) {
  const type = reference.mediaType ?? "image";
  if (type === "image" && reference.src)
    return (
      <OptimizedCdnImage
        src={reference.src}
        preset="thumb"
        alt=""
        draggable={false}
        className="pointer-events-none h-full w-full object-cover"
        loading="lazy"
        decoding="async"
      />
    );
  const Icon = MEDIA_ICONS[type];
  return (
    <span
      data-reference-type={type}
      className="grid h-full w-full place-items-center text-muted-foreground"
    >
      <Icon className="h-4 w-4" />
    </span>
  );
}

interface ReferenceImageRowProps {
  refs: RefImage[];
  onRemove: (id: string) => void;
  onReorder: (activeId: string, overId: string) => void;
  onUpload?: () => void;
  onPickFromCanvas: () => void;
  disabled?: boolean;
  itemLabel?: (reference: RefImage) => { title: string; reorder: string; remove: string };
  accessibility?: ComponentProps<typeof DndContext>["accessibility"];
  maxRefs?: number;
  empty?: boolean;
  limitLabel?: string;
  hideAddWhenFull?: boolean;
}

interface SortableReferenceImageProps {
  reference: RefImage;
  disabled: boolean;
  title?: string;
  onRemove: (id: string) => void;
  reorderLabel: string;
  lockedLabel: string;
  removeLabel: string;
  uploadingLabel: string;
}

function SortableReferenceImage({
  reference,
  disabled,
  title,
  onRemove,
  reorderLabel,
  lockedLabel,
  removeLabel,
  uploadingLabel,
}: SortableReferenceImageProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: reference.id,
    disabled: disabled || (reference.mediaType !== undefined && reference.mediaType !== "image"),
  });
  const isUploading = reference.status === "uploading";

  return (
    <div
      ref={setNodeRef}
      className={`group relative h-10 w-10 shrink-0 ${isDragging ? "z-10" : ""}`}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={reorderLabel}
        title={title}
        className={`h-full w-full cursor-grab overflow-hidden rounded-[7px] bg-accent outline-hidden active:cursor-grabbing focus-visible:ring-2 focus-visible:ring-ring ${
          isDragging ? "opacity-70" : ""
        }`}
      >
        <ReferenceThumbnail reference={reference} />
      </button>
      {isUploading ? (
        <output
          aria-live="polite"
          className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-muted text-muted-foreground"
          title={uploadingLabel}
        >
          <BerryOrbit className="size-2.5" />
          <span className="sr-only">{uploadingLabel}</span>
        </output>
      ) : reference.locked ? (
        <span
          className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-muted text-muted-foreground"
          title={lockedLabel}
        >
          <LockSimpleIcon className="h-2.5 w-2.5" weight="fill" />
        </span>
      ) : disabled ? null : (
        <button
          type="button"
          onClick={() => onRemove(reference.id)}
          className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-destructive text-destructive-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
          title={removeLabel}
        >
          <XIcon className="h-2.5 w-2.5" />
        </button>
      )}
    </div>
  );
}

export function ReferenceImageRow({
  refs,
  onRemove,
  onReorder,
  onUpload,
  onPickFromCanvas,
  disabled = false,
  itemLabel,
  accessibility,
  maxRefs,
  empty = false,
  limitLabel,
  hideAddWhenFull = false,
}: ReferenceImageRowProps) {
  const { t } = useTranslation("canvas");
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const canAdd = maxRefs === undefined || refs.length < maxRefs;

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (disabled || !over || active.id === over.id) return;
    onReorder(String(active.id), String(over.id));
  };

  if (refs.length === 0 && !empty) return null;

  return (
    <div className="relative flex items-center gap-2.5 px-3.5 py-1.5">
      {refs.length > 0 && (
        <div className="-my-1 flex min-w-0 items-center gap-2.5 overflow-x-auto py-1">
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            accessibility={accessibility}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={refs.map((reference) => reference.id)}
              strategy={horizontalListSortingStrategy}
            >
              {refs.map((reference, index) => (
                <SortableReferenceImage
                  key={reference.id}
                  reference={reference}
                  disabled={disabled}
                  title={itemLabel?.(reference).title}
                  onRemove={onRemove}
                  reorderLabel={
                    itemLabel?.(reference).reorder ?? t("unifiedBar.reorderRef", { n: index + 1 })
                  }
                  lockedLabel={t("unifiedBar.lockedRef")}
                  removeLabel={itemLabel?.(reference).remove ?? t("unifiedBar.removeRef")}
                  uploadingLabel={t("unifiedBar.uploadingRef")}
                />
              ))}
            </SortableContext>
          </DndContext>
        </div>
      )}

      {canAdd && !onUpload ? (
        <button
          type="button"
          disabled={disabled}
          onClick={onPickFromCanvas}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[7px] border border-dashed border-border/80 text-muted-foreground transition-colors hover:border-border hover:bg-accent/60 hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
          title={t("unifiedBar.addRef")}
          aria-label={t("unifiedBar.addRef")}
        >
          <PlusIcon className="h-4 w-4" />
        </button>
      ) : canAdd ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              disabled={disabled}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[7px] border border-dashed border-border/80 text-muted-foreground transition-colors hover:border-border hover:bg-accent/60 hover:text-foreground"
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
            style={{ zIndex: 300 }}
            className="w-44 rounded-[10px] bg-popover/75 p-1 backdrop-blur-md"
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
          className="flex h-10 w-10 shrink-0 cursor-not-allowed items-center justify-center rounded-[7px] border border-dashed border-border/60 text-muted-foreground/50"
          title={limitLabel ?? t("unifiedBar.addRef")}
        >
          <PlusIcon className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
