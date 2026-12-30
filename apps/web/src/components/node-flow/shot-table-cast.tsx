import { PlusIcon } from "@phosphor-icons/react";
import { FLOW_SHOT_LIMITS, MAX_FLOW_CAST } from "@repo/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { OptimizedCdnImage } from "@/components/common/optimized-cdn-image";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { CastView, ShotView } from "@/lib/node-flow-shots";
import { cn } from "@/lib/utils";
import { ToolField } from "./media-tool-dialog";
import { ShotTextCell } from "./shot-table-cells";
import { ShotThumbnail } from "./shot-table-media";
import { nodeFlowWheelGuard } from "./wheel-guard";

const chip =
  "inline-flex h-9 max-w-44 items-center gap-2 rounded-full border border-border/80 bg-background/60 pr-3 pl-1 text-[13px] transition-colors hover:bg-accent focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-60";

export interface CanvasPicture {
  nodeId: string;
  title: string;
  url: string;
}

export function ShotCastStrip({
  cast,
  pictures,
  disabled,
  onAdd,
  onChange,
  onRemove,
}: {
  cast: readonly CastView[];
  pictures: readonly CanvasPicture[];
  disabled: boolean;
  onAdd: () => void;
  onChange: (castId: string, patch: { name?: string; look?: string; nodeId?: string }) => void;
  onRemove: (castId: string) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  return (
    <section aria-label={t("shots.cast")} className="flex flex-wrap items-center gap-2">
      {cast.map((member) => (
        <CastChip
          key={member.id}
          member={member}
          pictures={pictures}
          disabled={disabled}
          onChange={(patch) => onChange(member.id, patch)}
          onRemove={() => onRemove(member.id)}
        />
      ))}
      {cast.length < MAX_FLOW_CAST && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-9 rounded-full px-3 text-[13px] text-muted-foreground"
          disabled={disabled}
          onClick={onAdd}
        >
          <PlusIcon />
          {t("shots.addCast")}
        </Button>
      )}
    </section>
  );
}

function CastChip({
  member,
  pictures,
  disabled,
  onChange,
  onRemove,
}: {
  member: CastView;
  pictures: readonly CanvasPicture[];
  disabled: boolean;
  onChange: (patch: { name?: string; look?: string; nodeId?: string }) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const [open, setOpen] = useState(false);
  const choices = pictures.filter((picture) => picture.nodeId !== member.nodeId);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className={cn(chip, open && "bg-accent")} disabled={disabled}>
          <ShotThumbnail
            portrait={member.image?.drawn}
            image={member.image}
            fallback={member.name.slice(0, 1)}
            className="size-7 rounded-full"
          />
          <span className="truncate">{member.name}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        ref={nodeFlowWheelGuard}
        align="start"
        sideOffset={8}
        collisionPadding={12}
        aria-label={member.name}
        className="grid max-h-[var(--radix-popover-content-available-height)] w-[min(320px,calc(100vw-24px))] gap-3 overflow-y-auto rounded-2xl border-border/80 p-4"
      >
        <ToolField label={t("shots.castName")}>
          <ShotTextCell
            singleLine
            value={member.name}
            label={t("shots.castName")}
            maxLength={FLOW_SHOT_LIMITS.name}
            className="rounded-lg bg-muted/60"
            onCommit={(name) => name.trim() && onChange({ name })}
          />
        </ToolField>
        <ToolField label={t("shots.castLook")}>
          <ShotTextCell
            value={member.look}
            label={t("shots.castLook")}
            maxLength={FLOW_SHOT_LIMITS.look}
            readOnly={member.locked}
            hint={t("shots.running")}
            className="rounded-lg bg-muted/60"
            onCommit={(look) => onChange({ look })}
          />
        </ToolField>
        {choices.length > 0 && (
          <ToolField label={t("shots.castPhoto")}>
            <div className="grid grid-cols-5 gap-1.5">
              {choices.slice(0, 20).map((picture) => (
                <button
                  key={picture.nodeId}
                  type="button"
                  aria-label={picture.title}
                  title={picture.title}
                  className="aspect-square overflow-hidden rounded-lg bg-muted outline-hidden ring-foreground transition-shadow hover:ring-1 focus-visible:ring-2"
                  onClick={() => {
                    onChange({ nodeId: picture.nodeId });
                    setOpen(false);
                  }}
                >
                  <OptimizedCdnImage
                    src={picture.url}
                    preset="thumb"
                    alt=""
                    loading="lazy"
                    className="size-full object-cover"
                  />
                </button>
              ))}
            </div>
          </ToolField>
        )}
        <div className="flex justify-end">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 rounded-full px-3 text-xs text-destructive hover:text-destructive"
            onClick={() => {
              setOpen(false);
              onRemove();
            }}
          >
            {t("shots.removeCast")}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function ShotCastPicker({
  shot,
  number,
  cast,
  disabled,
  onChange,
}: {
  shot: ShotView;
  number: number;
  cast: readonly CastView[];
  disabled: boolean;
  onChange: (castIds: string[]) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const present = cast.filter((member) => shot.castIds.includes(member.id));
  const names = present.map((member) => member.name).join(", ") || t("shots.nobody");
  if (cast.length === 0) return null;
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          aria-label={`${t("shots.number", { number })}, ${t("shots.castColumn")}: ${names}`}
          title={names}
          className="flex min-h-8 items-center rounded-full px-1 transition-colors hover:bg-accent focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none"
        >
          {present.length > 0 ? (
            <span className="flex -space-x-2">
              {present.map((member) => (
                <ShotThumbnail
                  key={member.id}
                  portrait={member.image?.drawn}
                  image={member.image}
                  fallback={member.name.slice(0, 1)}
                  className="size-7 rounded-full ring-2 ring-dialog"
                />
              ))}
            </span>
          ) : (
            <span className="px-1.5 text-xs text-muted-foreground">{t("shots.nobody")}</span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-40">
        {cast.map((member) => (
          <DropdownMenuCheckboxItem
            key={member.id}
            checked={shot.castIds.includes(member.id)}
            onSelect={(event) => event.preventDefault()}
            onCheckedChange={(checked) =>
              onChange(
                cast
                  .filter(({ id }) => (id === member.id ? checked : shot.castIds.includes(id)))
                  .map(({ id }) => id),
              )
            }
          >
            {member.name}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
