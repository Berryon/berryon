import { Button } from "@/components/ui/button";
import { ROUTES } from "@/lib/routes";
import { SCRIPT_SHAPE_TYPE } from "@/lib/shapes/script/script-types";
import { STORYBOARD_TABLE_TYPE } from "@/lib/shapes/storyboard-table/storyboard-table-types";
import { cn } from "@/lib/utils";
import {
  ArrowLeftIcon,
  CheckIcon,
  FloppyDiskIcon,
  ListNumbersIcon,
  ScrollIcon,
  SpinnerGapIcon,
} from "@phosphor-icons/react";
import type { ComponentProps } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { useEditor } from "tldraw";

type SaveStatus = "idle" | "saving" | "saved";

interface CanvasTopBarProps {
  projectName: string;
  onSave?: () => void;
  isSaving: boolean;
  saveStatus: SaveStatus;
}

function SurfaceButton({ className, ...props }: ComponentProps<typeof Button>) {
  return (
    <Button
      variant="outline"
      size="sm"
      className={cn(
        "h-10 rounded-full border-border/80 bg-popover/95 px-4 text-foreground shadow-[0_12px_32px_hsl(var(--foreground)/0.14)] hover:bg-accent/85 hover:text-foreground",
        className,
      )}
      {...props}
    />
  );
}

function SaveStateChip({
  isSaving,
  saveStatus,
  onSave,
}: Pick<CanvasTopBarProps, "isSaving" | "saveStatus" | "onSave">) {
  const { t } = useTranslation("canvas");
  const isBusy = isSaving || saveStatus === "saving";
  const isSaved = saveStatus === "saved";

  return (
    <button
      type="button"
      onClick={onSave}
      disabled={isBusy}
      className={cn(
        "inline-flex h-8 items-center gap-2 rounded-full border border-border/80 bg-popover/95 px-3 text-[11px] font-medium shadow-[inset_0_1px_0_hsl(var(--background)/0.9)] transition-colors",
        isBusy
          ? "cursor-wait text-foreground/80"
          : isSaved
            ? "bg-emerald-500/12 text-emerald-600 shadow-[inset_0_0_0_1px_rgba(16,185,129,0.18)] hover:bg-emerald-500/16 dark:text-emerald-400"
            : "text-muted-foreground hover:bg-accent/85 hover:text-foreground",
      )}
      title={t("topBar.saveProject")}
    >
      {isBusy ? (
        <>
          <SpinnerGapIcon className="h-3.5 w-3.5 animate-spin" />
          {t("topBar.saving")}
        </>
      ) : isSaved ? (
        <>
          <CheckIcon className="h-3.5 w-3.5 text-[#22C55E]" />
          {t("topBar.saved")}
        </>
      ) : (
        <>
          <FloppyDiskIcon className="h-3.5 w-3.5" />
          {t("topBar.manualSave")}
        </>
      )}
    </button>
  );
}

function createShapeAtCenter(editor: ReturnType<typeof useEditor>, type: string, dx = 0, dy = 0) {
  const center = editor.screenToPage(editor.getViewportScreenCenter());
  editor.createShape({ type: type as any, x: center.x + dx, y: center.y + dy });
}

export function CanvasTopBar({ projectName, onSave, isSaving, saveStatus }: CanvasTopBarProps) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");

  return (
    <div className="pointer-events-none fixed left-6 right-6 top-6 z-[300]">
      <div className="flex items-center justify-between gap-4">
        <div className="pointer-events-auto flex items-center gap-2">
          <SurfaceButton asChild className="pl-3.5 pr-4">
            <Link to={ROUTES.PROJECTS}>
              <ArrowLeftIcon className="mr-1.5 h-4 w-4" />
              {t("topBar.back")}
            </Link>
          </SurfaceButton>
          <div className="flex items-center rounded-full border border-border/80 bg-popover/95 pr-1 shadow-[0_12px_32px_hsl(var(--foreground)/0.14)]">
            <div className="px-4 py-2 text-sm font-medium text-foreground">{projectName}</div>
            <SaveStateChip isSaving={isSaving} saveStatus={saveStatus} onSave={onSave} />
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-border/80 bg-popover/95 p-1 shadow-[0_12px_32px_hsl(var(--foreground)/0.14)]">
          <SurfaceButton
            onClick={() => createShapeAtCenter(editor, SCRIPT_SHAPE_TYPE, -200, -160)}
            className="h-9 rounded-full border-transparent bg-transparent px-4 shadow-none hover:bg-accent/85"
          >
            <ScrollIcon className="mr-1.5 h-4 w-4" />
            {t("topBar.script")}
          </SurfaceButton>
          <SurfaceButton
            onClick={() => createShapeAtCenter(editor, STORYBOARD_TABLE_TYPE, -450, -200)}
            className="h-9 rounded-full border-transparent bg-transparent px-4 shadow-none hover:bg-accent/85"
          >
            <ListNumbersIcon className="mr-1.5 h-4 w-4" />
            {t("topBar.storyboard")}
          </SurfaceButton>
        </div>
      </div>
    </div>
  );
}
