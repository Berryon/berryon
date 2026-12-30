import {
  ArrowsClockwiseIcon,
  AtIcon,
  CheckIcon,
  CursorIcon,
  HandPalmIcon,
  PlusIcon,
  XIcon,
} from "@phosphor-icons/react";
import { flowNodeToken, type NodeFlowDocument, parseFlowMessage } from "@repo/shared";
import { type ClipboardEvent, type DragEvent, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useAssetDropZone } from "@/components/assets/asset-upload";
import {
  AgentAppendQueueDock,
  type AgentQueueDockController,
} from "@/components/canvas/agent-append-queue-dock";
import {
  AgentComposerChip,
  AgentComposerControls,
  AgentComposerDropOverlay,
  AgentComposerIconButton,
  AgentComposerShell,
  AgentSendButton,
} from "@/components/canvas/agent-composer-shell";
import { useAgentPanelWidth } from "@/components/canvas/agent-panel-frame";
import {
  hasComposerContent,
  type SerializedComposerDocument,
  serializeComposerDocument,
} from "@/components/canvas/chat-composer-document";
import {
  ChatComposerEditor,
  type ChatComposerEditorHandle,
} from "@/components/canvas/chat-composer-editor";
import { ComposerReferenceDisplays } from "@/components/canvas/chat-composer-reference-node";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { flowAgentPicture } from "@/lib/flow-agent-steps";
import type { FlowAgentRunController } from "@/pages/node-flow/use-flow-agent-run";
import { useAgentStore } from "@/stores/use-agent-store";
import {
  FlowAgentKindIcon,
  flowAgentDraftDocument,
  flowAgentDraftText,
  useFlowAgentMentionItems,
} from "./flow-agent-mention";
import type { FlowAgentDraft } from "./use-flow-agent-queue";
import { FLOW_AGENT_UPLOAD_ACCEPT, type useFlowAgentUploads } from "./use-flow-agent-uploads";

const modeIcons = { manual: HandPalmIcon, automatic: ArrowsClockwiseIcon };
const MAX_REFERENCES = 8;
const UPLOAD_PREFIX = "upload:";

type GenerationMode = Pick<FlowAgentRunController, "mode" | "setMode" | "billingEnabled" | "held">;

const draftKey = (projectId: string) => `berryon-chat-draft:${projectId}`;

function saveDraft(projectId: string, document: SerializedComposerDocument) {
  try {
    const kept = document.references.every(({ uploadState }) => uploadState === "ready");
    if (!hasComposerContent(document.content)) localStorage.removeItem(draftKey(projectId));
    else if (kept) localStorage.setItem(draftKey(projectId), JSON.stringify(document.editorJson));
  } catch {
    return;
  }
}

function readDraft(projectId: string) {
  try {
    const json = JSON.parse(localStorage.getItem(draftKey(projectId)) ?? "null");
    return json?.type === "doc" ? serializeComposerDocument(json) : null;
  } catch {
    return null;
  }
}

export function readFlowAgentDraftText(projectId: string) {
  const saved = readDraft(projectId);
  return saved ? flowAgentDraftText(saved, flowNodeToken) : "";
}

export function FlowAgentComposer({
  projectId,
  run,
  document,
  selectedIds,
  inFilm = false,
  working,
  disabled,
  uploads,
  queue,
  queueNote,
  onSend,
  onStop,
}: {
  projectId: string;
  run: GenerationMode;
  document: NodeFlowDocument;
  selectedIds: readonly string[];
  inFilm?: boolean;
  working: boolean;
  disabled: boolean;
  uploads: ReturnType<typeof useFlowAgentUploads>;
  queue: AgentQueueDockController;
  queueNote?: string;
  onSend: (draft: FlowAgentDraft) => boolean | Promise<boolean>;
  onStop: () => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const { t: canvas } = useTranslation("canvas");
  const draft = useAgentStore((state) => state.composerDraft);
  const setDraft = useAgentStore((state) => state.setComposerDraft);
  const editor = useRef<ChatComposerEditorHandle>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const restored = useRef(false);
  const [content, setContent] = useState<SerializedComposerDocument | null>(null);
  const [ignoredSelection, setIgnoredSelection] = useState("");
  const mentionItems = useFlowAgentMentionItems(document);
  const references = content?.references ?? [];
  const uploading = references.some(({ uploadState }) => uploadState === "uploading");

  useEffect(() => {
    if (disabled || restored.current || !editor.current?.getDocument()) return;
    restored.current = true;
    const saved = readDraft(projectId);
    if (saved && !useAgentStore.getState().composerDraft) editor.current.restore(saved);
  }, [disabled, projectId]);

  useEffect(() => {
    if (!parseFlowMessage(draft).some(({ type }) => type === "node")) return;
    editor.current?.restore(serializeComposerDocument(flowAgentDraftDocument(draft)));
    editor.current?.focus("end");
  }, [draft]);

  const selected = document.nodes.filter((node) => selectedIds.includes(node.id));
  const selectionKey = selected.map(({ id }) => id).join();
  const selectionShown = selected.length > 0 && ignoredSelection !== selectionKey;

  const send = async () => {
    const snapshot = editor.current?.getDocument();
    if (disabled || !snapshot || !hasComposerContent(snapshot.content)) return;
    if (snapshot.references.some(({ uploadState }) => uploadState === "uploading")) {
      toast.info(canvas("chat.referencesUploading"));
      return;
    }
    if (snapshot.references.some(({ uploadState }) => uploadState === "failed")) {
      toast.error(canvas("chat.referencesFailed"));
      return;
    }
    const result = onSend({
      document: snapshot,
      withoutSelection: selected.length > 0 && !selectionShown,
    });
    if (result === false) return;
    editor.current?.clear();
    setIgnoredSelection("");
    if (await result) return;
    if (!editor.current) saveDraft(projectId, snapshot);
    else if (!hasComposerContent(editor.current.getDocument()?.content ?? []))
      editor.current.restore(snapshot);
  };

  const start = async (id: string, file: File) => {
    const node = await uploads.upload(id, file);
    editor.current?.updateReference(
      id,
      node ? { id: node.id, label: node.title, uploadState: "ready" } : { uploadState: "failed" },
    );
  };
  const attach = (files: Iterable<File>) => {
    if (disabled) return;
    const media = [...files].filter(({ type }) => /^(image|video)\//.test(type));
    if (media.length === 0) {
      toast.error(canvas("errors.uploadUnsupportedType"));
      return;
    }
    const slots = MAX_REFERENCES - (editor.current?.getDocument()?.references.length ?? 0);
    if (media.length > slots) toast.info(canvas("chat.referenceLimit", { count: MAX_REFERENCES }));
    for (const file of media.slice(0, slots)) {
      const id = `${UPLOAD_PREFIX}${crypto.randomUUID()}`;
      const src = file.type.startsWith("image/") ? URL.createObjectURL(file) : "";
      editor.current?.insertReferences(
        [{ id, src, name: file.name, locked: false, status: "uploading" }],
        true,
      );
      void start(id, file);
    }
  };
  const drop = useAssetDropZone({ handleFiles: (files) => attach(files), disabled });
  const isolate =
    (handler: (event: DragEvent<HTMLFieldSetElement>) => void) =>
    (event: DragEvent<HTMLFieldSetElement>) => {
      event.stopPropagation();
      handler(event);
    };

  const display = (id: string) => {
    if (id.startsWith(UPLOAD_PREFIX)) {
      const file = uploads.fileFor(id);
      return {
        icon: <FlowAgentKindIcon type={file?.type.startsWith("video/") ? "video" : "image"} />,
        ...(file && {
          onRetry: () => {
            editor.current?.updateReference(id, { uploadState: "uploading" });
            void start(id, file);
          },
        }),
      };
    }
    const node = document.nodes.find((item) => item.id === id);
    if (!node) return { missing: true, icon: <FlowAgentKindIcon type="image" /> };
    return {
      src: flowAgentPicture(document, id),
      icon: <FlowAgentKindIcon type={node.type} />,
    };
  };

  let placeholder = t("flowAgent.placeholder");
  if (working) placeholder = t("flowAgent.placeholderWorking");
  else if (selectionShown) placeholder = t("flowAgent.placeholderSelected");
  else if (inFilm) placeholder = t("flowAgent.placeholderFilm");

  return (
    <div className="px-3 pb-3 pt-2">
      <input
        ref={fileInput}
        type="file"
        accept={FLOW_AGENT_UPLOAD_ACCEPT}
        multiple
        tabIndex={-1}
        aria-hidden
        className="sr-only"
        onChange={(event) => {
          attach([...(event.currentTarget.files ?? [])]);
          event.currentTarget.value = "";
        }}
      />
      <AgentAppendQueueDock
        coordinator={queue}
        isWorking={working}
        steerable={false}
        pauseLabel={queueNote}
      />
      <AgentComposerShell
        onDragEnter={isolate(drop.dropZoneProps.onDragEnter)}
        onDragOver={isolate(drop.dropZoneProps.onDragOver)}
        onDragLeave={isolate(drop.dropZoneProps.onDragLeave)}
        onDrop={isolate(drop.dropZoneProps.onDrop)}
        onPasteCapture={(event: ClipboardEvent<HTMLFieldSetElement>) => {
          if (event.clipboardData.files.length === 0) return;
          event.preventDefault();
          event.stopPropagation();
          attach([...event.clipboardData.files]);
        }}
      >
        <div className="nodrag nopan nowheel relative min-h-[138px] px-4 pb-2 pt-4">
          {selectionShown ? (
            <div className="mb-2 flex">
              <span
                data-flow-agent-selection
                className="inline-flex h-7 max-w-full items-center gap-1.5 rounded-[9px] border border-border/50 bg-muted/35 pr-1 pl-2 text-xs text-muted-foreground"
                title={selected.map((node) => node.title).join(" · ")}
              >
                <CursorIcon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {inFilm
                    ? selected[0]?.title || t("timeline.untitledVideo")
                    : t("flowAgent.selectedContext", { count: selected.length })}
                </span>
                <button
                  type="button"
                  className="grid h-5 w-5 shrink-0 place-items-center rounded-full transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
                  aria-label={t("flowAgent.removeSelection")}
                  onClick={() => setIgnoredSelection(selectionKey)}
                >
                  <XIcon className="h-3 w-3" />
                </button>
              </span>
            </div>
          ) : null}
          <ComposerReferenceDisplays.Provider value={display}>
            <ChatComposerEditor
              ref={editor}
              value={draft}
              disabled={disabled}
              mentionItems={references.length >= MAX_REFERENCES ? [] : mentionItems}
              getReferenceLabel={(index) => canvas("chat.referenceMentionLabel", { index })}
              placeholder={placeholder}
              onBlur={() => undefined}
              onFocus={() => undefined}
              onChange={(next) => {
                setContent(next);
                setDraft(next.text);
                if (restored.current) saveDraft(projectId, next);
              }}
              onSubmit={() => void send()}
            />
          </ComposerReferenceDisplays.Provider>
        </div>
        <AgentComposerControls
          start={
            <>
              <AgentComposerIconButton
                label={t("flowAgent.attach")}
                disabled={disabled || references.length >= MAX_REFERENCES}
                onClick={() => fileInput.current?.click()}
              >
                <PlusIcon className="h-4 w-4" />
              </AgentComposerIconButton>
              <AgentComposerIconButton
                label={t("flowAgent.mention.insert")}
                disabled={disabled || references.length >= MAX_REFERENCES}
                onClick={() => editor.current?.insertMentionTrigger()}
              >
                <AtIcon className="h-4 w-4" weight="bold" />
              </AgentComposerIconButton>
            </>
          }
          end={
            <>
              {run.billingEnabled ? <GenerationModeChip run={run} /> : null}
              <AgentSendButton
                working={working}
                disabled={disabled || uploading || !draft.trim()}
                onSend={() => void send()}
                onStop={onStop}
              />
            </>
          }
        />
        {drop.isDragging ? <AgentComposerDropOverlay label={t("flowAgent.drop")} /> : null}
      </AgentComposerShell>
    </div>
  );
}

function GenerationModeChip({ run }: { run: GenerationMode }) {
  const { t } = useTranslation("nodeFlow");
  const [open, setOpen] = useState(false);
  const panelWidth = useAgentPanelWidth();
  const CurrentIcon = modeIcons[run.mode];
  return (
    <Popover open={open && !run.held} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <AgentComposerChip
          icon={<CurrentIcon className="h-3.5 w-3.5 shrink-0" />}
          disabled={run.held}
          aria-label={t("flowAgent.mode.label", { mode: t(`flowAgent.mode.${run.mode}.short`) })}
          style={{ maxWidth: Math.min(220, panelWidth - 164) }}
        >
          {t(`flowAgent.mode.${run.mode}.short`)}
        </AgentComposerChip>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        side="top"
        sideOffset={8}
        collisionPadding={16}
        style={{ zIndex: 300 }}
        className="w-[min(280px,calc(100vw-24px))] rounded-[18px] border-border/80 bg-popover/95 p-1.5 shadow-[0_24px_60px_rgba(0,0,0,0.45)] backdrop-blur-xl"
      >
        {(["manual", "automatic"] as const).map((mode) => {
          const checked = run.mode === mode;
          const Icon = modeIcons[mode];
          return (
            <button
              key={mode}
              type="button"
              aria-pressed={checked}
              onClick={() => {
                run.setMode(mode);
                setOpen(false);
              }}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13px] text-foreground transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-hidden aria-pressed:bg-accent"
            >
              <Icon className="size-4 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{t(`flowAgent.mode.${mode}.title`)}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  {t(`flowAgent.mode.${mode}.hint`)}
                </span>
              </span>
              {checked ? <CheckIcon className="h-4 w-4 shrink-0" /> : null}
            </button>
          );
        })}
      </PopoverContent>
    </Popover>
  );
}
