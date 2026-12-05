import {
  CaretDownIcon,
  CheckIcon,
  ImagesIcon,
  ListBulletsIcon,
  ListNumbersIcon,
  MinusIcon,
  ParagraphIcon,
  PenNibIcon,
  TableIcon,
  TextBIcon,
  TextHOneIcon,
  TextHThreeIcon,
  TextHTwoIcon,
  TextItalicIcon,
} from "@phosphor-icons/react";
import { ASSET_STYLES } from "@repo/shared";
import type { Editor } from "@tiptap/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { type TLShapeId, useEditor } from "tldraw";
import { BerryOrbit } from "@/components/common/berryon-loader";
import { useExpandScript } from "@/lib/agent/use-expand-script";
import { useGenerateAssets } from "@/lib/agent/use-generate-assets";
import { useGenerateStoryboardTable } from "@/lib/agent/use-generate-storyboard-table";
import { SCRIPT_SHAPE_TYPE, type TLScriptShape } from "@/lib/shapes/script/script-types";
import { useAIStore } from "@/stores/use-ai-store";
import { PendingActionLabel } from "./pending-action-label";
import { scriptEditorMap } from "./script-editor/script-editor-store";

function ToolbarButton({
  onClick,
  active,
  children,
  title,
}: {
  onClick: () => void;
  active?: boolean;
  children: React.ReactNode;
  title?: string;
}) {
  return (
    <button
      type="button"
      onPointerDown={(e) => {
        e.preventDefault(); // Prevent tiptap from losing focus
        onClick();
      }}
      title={title}
      className={`rounded-[8px] p-1 transition-colors ${
        active
          ? "bg-accent text-foreground"
          : "text-muted-foreground hover:bg-accent/80 hover:text-foreground"
      }`}
    >
      {children}
    </button>
  );
}

function Separator() {
  return <div className="mx-0.5 h-4 w-px bg-border/80" />;
}

function FormatButtons({ tiptap }: { tiptap: Editor }) {
  const { t } = useTranslation("canvas");
  const iconSize = "h-3.5 w-3.5";

  return (
    <>
      <ToolbarButton
        onClick={() => tiptap.chain().focus().toggleHeading({ level: 1 }).run()}
        active={tiptap.isActive("heading", { level: 1 })}
        title={t("scriptToolbar.heading1")}
      >
        <TextHOneIcon className={iconSize} />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => tiptap.chain().focus().toggleHeading({ level: 2 }).run()}
        active={tiptap.isActive("heading", { level: 2 })}
        title={t("scriptToolbar.heading2")}
      >
        <TextHTwoIcon className={iconSize} />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => tiptap.chain().focus().toggleHeading({ level: 3 }).run()}
        active={tiptap.isActive("heading", { level: 3 })}
        title={t("scriptToolbar.heading3")}
      >
        <TextHThreeIcon className={iconSize} />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => tiptap.chain().focus().setParagraph().run()}
        active={tiptap.isActive("paragraph") && !tiptap.isActive("heading")}
        title={t("scriptToolbar.paragraph")}
      >
        <ParagraphIcon className={iconSize} />
      </ToolbarButton>

      <Separator />

      <ToolbarButton
        onClick={() => tiptap.chain().focus().toggleBold().run()}
        active={tiptap.isActive("bold")}
        title={t("scriptToolbar.bold")}
      >
        <TextBIcon className={iconSize} />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => tiptap.chain().focus().toggleItalic().run()}
        active={tiptap.isActive("italic")}
        title={t("scriptToolbar.italic")}
      >
        <TextItalicIcon className={iconSize} />
      </ToolbarButton>

      <Separator />

      <ToolbarButton
        onClick={() => tiptap.chain().focus().toggleBulletList().run()}
        active={tiptap.isActive("bulletList")}
        title={t("scriptToolbar.bulletList")}
      >
        <ListBulletsIcon className={iconSize} />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => tiptap.chain().focus().toggleOrderedList().run()}
        active={tiptap.isActive("orderedList")}
        title={t("scriptToolbar.orderedList")}
      >
        <ListNumbersIcon className={iconSize} />
      </ToolbarButton>
      <ToolbarButton
        onClick={() => tiptap.chain().focus().setHorizontalRule().run()}
        title={t("scriptToolbar.divider")}
      >
        <MinusIcon className={iconSize} />
      </ToolbarButton>
    </>
  );
}

function StyleSelect() {
  const assetStyleId = useAIStore((s) => s.assetStyleId);
  const setAssetStyleId = useAIStore((s) => s.setAssetStyleId);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const activeStyle = ASSET_STYLES.find((s) => s.id === assetStyleId) ?? ASSET_STYLES[0];

  useEffect(() => {
    if (!open) return;
    const handleClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", handleClick);
    return () => document.removeEventListener("pointerdown", handleClick);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent/80 hover:text-foreground"
      >
        <span>{activeStyle.name}</span>
        <CaretDownIcon className="h-3 w-3" />
      </button>
      {open && (
        <div className="absolute bottom-full left-0 z-50 mb-2 min-w-[140px] rounded-[12px] border border-border/80 bg-popover/75 backdrop-blur-md p-1">
          {ASSET_STYLES.map((style) => (
            <button
              key={style.id}
              type="button"
              onClick={() => {
                setAssetStyleId(style.id);
                setOpen(false);
              }}
              className={`flex w-full items-center gap-2 rounded-[8px] px-2.5 py-1.5 text-xs transition-colors ${
                style.id === assetStyleId
                  ? "bg-accent text-foreground"
                  : "text-muted-foreground hover:bg-accent/80 hover:text-foreground"
              }`}
            >
              <span className="flex-1 text-left">{style.name}</span>
              {style.id === assetStyleId && <CheckIcon className="h-3 w-3" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function ScriptToolbar() {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const { expandScript, isExpanding } = useExpandScript();
  const { generate: generateTable, isGenerating: isGeneratingTable } = useGenerateStoryboardTable();
  const { generate: generateAssets, isGenerating: isGeneratingAssets } = useGenerateAssets();
  const [selectedScriptId, setSelectedScriptId] = useState<TLShapeId | null>(null);
  const [toolbarPosition, setToolbarPosition] = useState<{ x: number; y: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [, forceUpdate] = useState(0);

  // Track dragging ONLY while a script shape is selected (zero idle polling timers).
  useEffect(() => {
    if (!selectedScriptId) {
      setIsDragging(false);
      return;
    }
    const checkDragging = () => {
      const next = editor.inputs.isDragging;
      setIsDragging((prev) => (prev === next ? prev : next));
    };
    checkDragging();
    const interval = setInterval(checkDragging, 50);
    return () => clearInterval(interval);
  }, [editor, selectedScriptId]);

  // Track selection with referential equality guards
  const updateSelection = useCallback(() => {
    const shapes = editor.getSelectedShapes();
    const shape = shapes[0];
    if (shapes.length === 1 && shape.type === SCRIPT_SHAPE_TYPE) {
      setSelectedScriptId((prev) => (prev === shape.id ? prev : shape.id));
      const bounds = editor.getShapePageBounds(shape.id);
      if (bounds) {
        const screenPoint = editor.pageToScreen({ x: bounds.x + bounds.w / 2, y: bounds.y });
        const nextX = screenPoint.x;
        const nextY = screenPoint.y - 48;
        setToolbarPosition((prev) =>
          prev && prev.x === nextX && prev.y === nextY ? prev : { x: nextX, y: nextY },
        );
      }
    } else {
      setSelectedScriptId((prev) => (prev === null ? prev : null));
      setToolbarPosition((prev) => (prev === null ? prev : null));
    }
  }, [editor]);

  useEffect(() => {
    updateSelection();
    const dispose = editor.store.listen(() => updateSelection());
    return () => dispose();
  }, [editor, updateSelection]);

  // Get the tiptap editor for the selected script shape
  const tiptapEditor = selectedScriptId ? (scriptEditorMap.get(selectedScriptId) ?? null) : null;

  // Listen to tiptap editor state changes to re-render active states
  useEffect(() => {
    if (!tiptapEditor) return;
    const handler = () => forceUpdate((n) => n + 1);
    tiptapEditor.on("selectionUpdate", handler);
    tiptapEditor.on("transaction", handler);
    return () => {
      tiptapEditor.off("selectionUpdate", handler);
      tiptapEditor.off("transaction", handler);
    };
  }, [tiptapEditor]);

  const getScriptParams = useCallback(() => {
    if (!selectedScriptId) return null;
    const shape = editor.getShape<TLScriptShape>(selectedScriptId);
    if (!shape) return null;
    return {
      scriptShapeId: selectedScriptId,
      scriptContent: shape.props.content,
      scriptTitle: shape.props.title,
    };
  }, [editor, selectedScriptId]);

  const handleGenerateTable = useCallback(async () => {
    const params = getScriptParams();
    if (params) await generateTable(params);
  }, [getScriptParams, generateTable]);

  const handleGenerateAssets = useCallback(async () => {
    const params = getScriptParams();
    if (params) await generateAssets(params);
  }, [getScriptParams, generateAssets]);

  if (!selectedScriptId || !toolbarPosition || isDragging) return null;

  return (
    <div
      className="pointer-events-auto fixed z-50 flex items-center gap-1 whitespace-nowrap rounded-full border border-border/80 bg-popover/75 backdrop-blur-md px-2 py-2"
      style={{
        left: toolbarPosition.x,
        top: toolbarPosition.y,
        transform: "translateX(-50%)",
      }}
    >
      {tiptapEditor && <FormatButtons tiptap={tiptapEditor} />}
      {tiptapEditor && <Separator />}
      <button
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          if (selectedScriptId && !isExpanding) expandScript(selectedScriptId);
        }}
        aria-busy={isExpanding}
        disabled={isExpanding}
        className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent/80 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isExpanding ? <BerryOrbit className="size-3.5" /> : <PenNibIcon className="h-3.5 w-3.5" />}
        <PendingActionLabel
          pending={isExpanding}
          label={t("scriptToolbar.polishExpand")}
          pendingLabel={t("scriptToolbar.polishing")}
        />
      </button>
      <Separator />
      <StyleSelect />
      <button
        type="button"
        onClick={handleGenerateAssets}
        aria-busy={isGeneratingAssets}
        disabled={isGeneratingAssets}
        className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent/80 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isGeneratingAssets ? (
          <BerryOrbit className="size-3.5" />
        ) : (
          <ImagesIcon className="h-3.5 w-3.5" />
        )}
        <PendingActionLabel
          pending={isGeneratingAssets}
          label={t("scriptToolbar.generateAssets")}
          pendingLabel={t("scriptToolbar.generating")}
        />
      </button>
      <Separator />
      <button
        type="button"
        onClick={handleGenerateTable}
        aria-busy={isGeneratingTable}
        disabled={isGeneratingTable}
        className="flex items-center gap-1.5 rounded-full bg-accent px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-accent/90 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isGeneratingTable ? (
          <BerryOrbit className="size-3.5" />
        ) : (
          <TableIcon className="h-3.5 w-3.5" />
        )}
        <PendingActionLabel
          pending={isGeneratingTable}
          label={t("scriptToolbar.generateStoryboard")}
          pendingLabel={t("scriptToolbar.generating")}
        />
      </button>
    </div>
  );
}
