import { Button } from "@/components/ui/button";
import { ROUTES } from "@/lib/routes";
import { CHARACTER_CARD_TYPE } from "@/lib/shapes/character-card/character-card-types";
import { SCRIPT_SHAPE_TYPE } from "@/lib/shapes/script/script-types";
import { STORYBOARD_CARD_TYPE } from "@/lib/shapes/storyboard-card/storyboard-card-types";
import { STORYBOARD_TABLE_TYPE } from "@/lib/shapes/storyboard-table/storyboard-table-types";
import {
  ArrowLeft,
  Check,
  FilmStrip,
  FloppyDisk,
  ListNumbers,
  Scroll,
  SpinnerGap,
  UserPlus,
} from "@phosphor-icons/react";
import { Link } from "react-router-dom";
import { useEditor } from "tldraw";

type SaveStatus = "idle" | "saving" | "saved";

interface CanvasTopBarProps {
  projectName: string;
  onSave?: () => void;
  isSaving: boolean;
  saveStatus: SaveStatus;
}

function createShapeAtCenter(editor: ReturnType<typeof useEditor>, type: string, dx = 0, dy = 0) {
  const center = editor.screenToPage(editor.getViewportScreenCenter());
  editor.createShape({ type: type as any, x: center.x + dx, y: center.y + dy });
}

export function CanvasTopBar({ projectName, onSave, isSaving, saveStatus }: CanvasTopBarProps) {
  const editor = useEditor();

  return (
    <div className="pointer-events-auto fixed left-4 top-4 z-[300] flex items-center gap-2">
      <Button
        asChild
        variant="outline"
        size="sm"
        className="border-white/10 bg-surface shadow-sm hover:bg-muted"
      >
        <Link to={ROUTES.PROJECTS}>
          <ArrowLeft className="mr-1.5 h-4 w-4" />
          返回
        </Link>
      </Button>
      <div className="rounded-lg border border-white/10 bg-surface px-3 py-1.5 text-sm font-medium shadow-sm">
        {projectName}
      </div>
      <Button
        variant="outline"
        size="sm"
        onClick={onSave}
        disabled={isSaving || saveStatus === "saving"}
        className="border-white/10 bg-surface shadow-sm hover:bg-muted"
      >
        {saveStatus === "saving" ? (
          <>
            <SpinnerGap className="mr-1.5 h-4 w-4 animate-spin" />
            保存中
          </>
        ) : saveStatus === "saved" ? (
          <>
            <Check className="mr-1.5 h-4 w-4 text-[#22C55E]" />
            已保存
          </>
        ) : (
          <>
            <FloppyDisk className="mr-1.5 h-4 w-4" />
            保存
          </>
        )}
      </Button>
      <Button
        variant="outline"
        size="sm"
        onClick={() => createShapeAtCenter(editor, CHARACTER_CARD_TYPE, -120, -160)}
        className="border-white/10 bg-surface shadow-sm hover:bg-muted"
      >
        <UserPlus className="mr-1.5 h-4 w-4" />
        角色卡
      </Button>
      <Button
        variant="outline"
        size="sm"
        onClick={() => createShapeAtCenter(editor, SCRIPT_SHAPE_TYPE, -200, -160)}
        className="border-white/10 bg-surface shadow-sm hover:bg-muted"
      >
        <Scroll className="mr-1.5 h-4 w-4" />
        脚本
      </Button>
      <Button
        variant="outline"
        size="sm"
        onClick={() => createShapeAtCenter(editor, STORYBOARD_CARD_TYPE, -400, -240)}
        className="border-white/10 bg-surface shadow-sm hover:bg-muted"
      >
        <FilmStrip className="mr-1.5 h-4 w-4" />
        分镜
      </Button>
      <Button
        variant="outline"
        size="sm"
        onClick={() => createShapeAtCenter(editor, STORYBOARD_TABLE_TYPE, -450, -200)}
        className="border-white/10 bg-surface shadow-sm hover:bg-muted"
      >
        <ListNumbers className="mr-1.5 h-4 w-4" />
        分镜表
      </Button>
    </div>
  );
}
