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
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { DotsThreeIcon } from "@phosphor-icons/react";
import { FLOW_SHOT_LIMITS, MAX_FLOW_SHOTS } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { CastView, ShotPatch, ShotView } from "@/lib/node-flow-shots";
import { cn } from "@/lib/utils";
import { ShotCastPicker } from "./shot-table-cast";
import { ShotTextCell } from "./shot-table-cells";
import { ShotThumbnail } from "./shot-table-media";

const COLUMNS =
  "md:grid-cols-[36px_60px_minmax(0,1.5fr)_minmax(0,1.1fr)_minmax(0,1fr)_84px_72px_32px]";

export interface ShotRowActions {
  onChange: (shotId: string, patch: ShotPatch) => void;
  onInsert: (index: number) => void;
  onMove: (from: number, to: number) => void;
  onRemove: (shotId: string) => void;
  onLocate: (nodeId: string) => void;
}

export function ShotRows({
  shots,
  cast,
  durations,
  portrait,
  disabled,
  ...actions
}: {
  shots: readonly ShotView[];
  cast: readonly CastView[];
  durations: readonly number[];
  portrait: boolean;
  disabled: boolean;
} & ShotRowActions) {
  const { t } = useTranslation("nodeFlow");
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const from = shots.findIndex((shot) => shot.id === active.id);
    const to = shots.findIndex((shot) => shot.id === over?.id);
    if (from >= 0 && to >= 0 && from !== to) actions.onMove(from, to);
  };
  return (
    <div>
      <div
        aria-hidden
        className={cn(
          "sticky top-0 z-10 hidden gap-2 border-b border-border/80 bg-dialog px-1 pb-2 text-xs text-muted-foreground md:grid",
          COLUMNS,
        )}
      >
        <span />
        <span />
        <span className="px-2">{t("shots.scene")}</span>
        <span className="px-2">{t("shots.motion")}</span>
        <span className="px-2">{t("shots.line")}</span>
        <span className="px-1">{cast.length > 0 && t("shots.castColumn")}</span>
        <span className="px-1">{t("shots.length")}</span>
      </div>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext
          items={shots.map((shot) => shot.id)}
          strategy={verticalListSortingStrategy}
          disabled={disabled}
        >
          <ol aria-label={t("shots.title")} className="divide-y divide-border/60">
            {shots.map((shot, index) => (
              <ShotRow
                key={shot.id}
                shot={shot}
                index={index}
                count={shots.length}
                cast={cast}
                durations={durations}
                portrait={portrait}
                disabled={disabled}
                {...actions}
              />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
    </div>
  );
}

function ShotRow({
  shot,
  index,
  count,
  cast,
  durations,
  portrait,
  disabled,
  onChange,
  onInsert,
  onMove,
  onRemove,
  onLocate,
}: {
  shot: ShotView;
  index: number;
  count: number;
  cast: readonly CastView[];
  durations: readonly number[];
  portrait: boolean;
  disabled: boolean;
} & ShotRowActions) {
  const { t } = useTranslation("nodeFlow");
  const number = index + 1;
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: shot.id,
    disabled,
  });
  const nodeId = shot.video?.nodeId ?? shot.image?.nodeId;
  const name = t("shots.number", { number });
  const label = (key: string) => `${name}, ${t(`shots.${key}`)}`;
  const lockHint = (running: boolean) => t(running ? "shots.running" : "shots.editOnCanvas");
  const seconds = durations.includes(shot.seconds)
    ? durations
    : [...durations, shot.seconds].sort((a, b) => a - b);
  const text = (key: "scene" | "motion" | "line", locked: boolean, running: boolean) => (
    <ShotTextCell
      value={shot[key]}
      label={label(key)}
      caption={t(`shots.${key}`)}
      maxLength={FLOW_SHOT_LIMITS[key]}
      singleLine={key === "line"}
      readOnly={disabled || locked}
      hint={locked ? lockHint(running) : undefined}
      className="max-md:col-span-full"
      onCommit={(value) => onChange(shot.id, { [key]: value })}
    />
  );
  return (
    <li
      ref={setNodeRef}
      aria-label={name}
      data-shot-row={shot.id}
      className={cn(
        "grid grid-cols-[36px_60px_minmax(0,1fr)_auto_32px] items-start gap-x-2 gap-y-1 px-1 py-2",
        COLUMNS,
        isDragging && "relative z-20 rounded-xl bg-popover shadow-xl",
      )}
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={t("shots.drag", { number })}
        disabled={disabled}
        className="grid h-8 w-9 cursor-grab touch-none place-items-center rounded-lg text-[13px] text-muted-foreground tabular-nums transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing disabled:cursor-default"
      >
        {number}
      </button>
      {nodeId ? (
        <button
          type="button"
          aria-label={t("shots.locate", { number })}
          title={t("shots.locate", { number })}
          onClick={() => onLocate(nodeId)}
          className="justify-self-center rounded-lg focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ShotThumbnail
            image={shot.image}
            video={shot.video}
            className={portrait ? "h-[72px] w-[42px]" : "h-[38px] w-[60px]"}
          />
        </button>
      ) : (
        <ShotThumbnail
          image={null}
          className={cn(
            "justify-self-center",
            portrait ? "h-[72px] w-[42px]" : "h-[38px] w-[60px]",
          )}
        />
      )}
      <div className="contents max-md:order-last">
        {text("scene", shot.sceneLocked, shot.image?.state === "running")}
        {text("motion", shot.motionLocked, shot.video?.state === "running")}
        <div className="min-w-0 max-md:col-span-full">
          {shot.line && (
            <SpeakerPicker
              shot={shot}
              cast={cast}
              label={`${name}, ${t("shots.speaker")}`}
              disabled={disabled || shot.videoLocked}
              onChange={(speaker) => onChange(shot.id, { speaker })}
            />
          )}
          {text("line", shot.videoLocked, true)}
        </div>
      </div>
      <div className="flex min-h-8 items-center max-md:col-start-3 max-md:row-start-1">
        <ShotCastPicker
          shot={shot}
          number={number}
          cast={cast}
          disabled={disabled || shot.sceneLocked}
          onChange={(castIds) => onChange(shot.id, { castIds })}
        />
      </div>
      <Select
        value={String(shot.seconds)}
        disabled={disabled || shot.videoLocked}
        onValueChange={(value) => onChange(shot.id, { seconds: Number(value) })}
      >
        <SelectTrigger
          aria-label={label("length")}
          className="h-8 rounded-lg border-0 bg-transparent px-2 text-[13px] tabular-nums shadow-none hover:bg-accent max-md:col-start-4 max-md:row-start-1"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="max-h-72">
          {seconds.map((value) => (
            <SelectItem key={value} value={String(value)} className="text-xs tabular-nums">
              {t("shots.seconds", { seconds: value })}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8 max-md:col-start-5 max-md:row-start-1"
            aria-label={t("shots.more", { number })}
            disabled={disabled}
          >
            <DotsThreeIcon className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-40">
          <DropdownMenuItem disabled={count >= MAX_FLOW_SHOTS} onSelect={() => onInsert(index + 1)}>
            {t("shots.insertBelow")}
          </DropdownMenuItem>
          <DropdownMenuItem disabled={index === 0} onSelect={() => onMove(index, index - 1)}>
            {t("shots.moveUp")}
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={index === count - 1}
            onSelect={() => onMove(index, index + 1)}
          >
            {t("shots.moveDown")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="text-destructive focus:text-destructive"
            disabled={count === 1 || shot.sceneLocked || shot.videoLocked}
            onSelect={() => onRemove(shot.id)}
          >
            {t("shots.remove")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}

const NARRATOR = "narrator:";

function SpeakerPicker({
  shot,
  cast,
  label,
  disabled,
  onChange,
}: {
  shot: ShotView;
  cast: readonly CastView[];
  label: string;
  disabled: boolean;
  onChange: (speaker: string) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const speaker = shot.speaker ?? "";
  const names = [...new Set([...cast.map((member) => member.name), speaker])].filter(Boolean);
  return (
    <Select
      value={speaker || NARRATOR}
      disabled={disabled}
      onValueChange={(value) => onChange(value === NARRATOR ? "" : value)}
    >
      <SelectTrigger
        aria-label={label}
        className="h-6 w-fit max-w-full gap-1 rounded-md border-0 bg-transparent px-2 text-xs text-muted-foreground shadow-none hover:bg-accent"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="max-h-72">
        <SelectItem value={NARRATOR} className="text-xs">
          {t("shots.narrator")}
        </SelectItem>
        {names.map((name) => (
          <SelectItem key={name} value={name} className="text-xs">
            {name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
