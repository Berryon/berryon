import {
  ArrowCounterClockwiseIcon,
  ArrowsClockwiseIcon,
  ArrowUpIcon,
  ChatCircleIcon,
  CheckIcon,
  PencilSimpleIcon,
  TrashIcon,
  XIcon,
} from "@phosphor-icons/react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import type { useAgentAppendCoordinator } from "@/lib/agent/use-agent-append-coordinator";
import { hasComposerContent, type SerializedComposerDocument } from "./chat-composer-document";
import { ChatComposerEditor, type ChatComposerEditorHandle } from "./chat-composer-editor";

type Coordinator = ReturnType<typeof useAgentAppendCoordinator>;
export type AgentQueueDockController = Pick<
  Coordinator,
  | "items"
  | "pauseReason"
  | "isDispatching"
  | "canSteer"
  | "setEditingItem"
  | "pendingSteers"
  | "pendingSubmission"
  | "editItem"
  | "deleteItem"
  | "steerItem"
  | "reconcile"
  | "resume"
  | "requeueSteer"
>;
type QueueItem = Coordinator["items"][number];

function QueueAction({
  label,
  children,
  onClick,
  disabled = false,
}: {
  label: string;
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="size-7 shrink-0 text-muted-foreground hover:text-foreground"
          aria-label={label}
          disabled={disabled}
          onClick={onClick}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

function QueueEdit({
  item,
  onSave,
  onCancel,
}: {
  item: QueueItem;
  onSave: (document: SerializedComposerDocument) => boolean;
  onCancel: () => void;
}) {
  const { t } = useTranslation("canvas");
  const editor = useRef<ChatComposerEditorHandle>(null);
  const [valid, setValid] = useState(true);
  function save() {
    const document = editor.current?.getDocument();
    if (!document || !hasComposerContent(document.content)) {
      setValid(false);
      return;
    }
    setValid(onSave(document));
  }
  return (
    <div className="px-3 py-1.5">
      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1 rounded-md border border-border bg-background px-2">
          <ChatComposerEditor
            ref={editor}
            value=""
            initialDocument={item.snapshot.document.editorJson}
            compact
            preserveInlineContent
            disabled={false}
            getReferenceLabel={(index) => t("chat.referenceMentionLabel", { index })}
            mentionItems={[]}
            placeholder={t("chat.append.editPlaceholder")}
            onBlur={() => {}}
            onFocus={() => {}}
            onChange={() => setValid(true)}
            onSubmit={save}
            onCancel={onCancel}
          />
        </div>
        <QueueAction label={t("chat.append.save")} onClick={save}>
          <CheckIcon size={14} />
        </QueueAction>
        <QueueAction label={t("chat.append.cancelEdit")} onClick={onCancel}>
          <XIcon size={14} />
        </QueueAction>
      </div>
      {!valid && (
        <p role="alert" className="pt-1 text-xs text-destructive">
          {t("chat.append.editRejected")}
        </p>
      )}
    </div>
  );
}

export function AgentAppendQueueDock({
  coordinator,
  isWorking,
  steerable = true,
  pauseLabel,
}: {
  coordinator: AgentQueueDockController;
  isWorking: boolean;
  steerable?: boolean;
  pauseLabel?: string;
}) {
  const { t } = useTranslation("canvas");
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const { items, pauseReason, isDispatching, canSteer, setEditingItem } = coordinator;
  const pendingSteers = coordinator.pendingSteers.filter((item) => item.status !== "applied");
  const pendingSubmission = isWorking ? null : coordinator.pendingSubmission;
  const finishEditing = () => {
    setEditingItem(null);
    setEditing(null);
  };
  useEffect(() => () => setEditingItem(null), [setEditingItem]);
  useEffect(() => {
    if (editing && !items.some((item) => item.id === editing)) {
      setEditingItem(null);
      setEditing(null);
    }
  }, [editing, items, setEditingItem]);
  if (!items.length && !pendingSteers.length && !pendingSubmission) return null;
  const reportActionError = (error: unknown) => {
    toast.error(error instanceof Error ? error.message : t("common:errors.operationFailed"));
  };
  function row(item: QueueItem) {
    if (editing === item.id)
      return (
        <li key={item.id}>
          <QueueEdit
            item={item}
            onCancel={finishEditing}
            onSave={(document) => {
              if (!coordinator.editItem(item.id, document)) return false;
              finishEditing();
              return true;
            }}
          />
        </li>
      );
    const mutable = item.status === "queued";
    return (
      <li key={item.id} className="flex h-9 min-w-0 items-center gap-1 pl-3 pr-1.5">
        <ChatCircleIcon
          size={14}
          className="mr-1 shrink-0 text-muted-foreground"
          aria-hidden="true"
        />
        <span className="min-w-0 flex-1 truncate text-xs" title={item.snapshot.document.text}>
          {item.snapshot.document.text}
        </span>
        <QueueAction
          label={t("chat.append.edit")}
          disabled={!mutable || isDispatching}
          onClick={() => {
            setEditingItem(item.id);
            setEditing(item.id);
          }}
        >
          <PencilSimpleIcon size={14} />
        </QueueAction>
        <QueueAction
          label={t("chat.append.delete")}
          disabled={!mutable || isDispatching}
          onClick={() => coordinator.deleteItem(item.id)}
        >
          <TrashIcon size={14} />
        </QueueAction>
        {steerable ? (
          <QueueAction
            label={t("chat.append.steer")}
            disabled={!mutable || !canSteer || isDispatching}
            onClick={() => void coordinator.steerItem(item.id).catch(reportActionError)}
          >
            <ArrowUpIcon size={14} />
          </QueueAction>
        ) : null}
      </li>
    );
  }
  return (
    <TooltipProvider delayDuration={250}>
      <div
        data-agent-append-queue
        className="mx-3 -mb-[3px] overflow-hidden rounded-t-xl border border-b-0 border-border bg-muted/60 pb-[3px]"
      >
        {pendingSubmission && (
          <div className="flex h-9 min-w-0 items-center gap-2 pl-3 pr-1.5 text-xs text-muted-foreground">
            <span className="shrink-0">{t("chat.append.receipt.runUnknown")}</span>
            <span
              className="min-w-0 flex-1 truncate"
              title={pendingSubmission.snapshot.document.text}
            >
              {pendingSubmission.snapshot.document.text}
            </span>
            <QueueAction
              label={t("chat.append.reconcile")}
              disabled={isDispatching}
              onClick={() => void coordinator.reconcile().catch(reportActionError)}
            >
              <ArrowsClockwiseIcon size={14} />
            </QueueAction>
          </div>
        )}
        {pendingSteers.length > 0 && (
          <ul aria-label={t("chat.append.receipts")}>
            {pendingSteers.map((item) => (
              <li
                key={item.id}
                className="flex h-9 min-w-0 items-center gap-2 pl-3 pr-1.5 text-xs text-muted-foreground"
              >
                <span className="shrink-0">
                  {t(
                    item.terminal
                      ? "chat.append.receipt.unapplied"
                      : `chat.append.receipt.${item.status}`,
                  )}
                </span>
                <span className="min-w-0 flex-1 truncate" title={item.snapshot.document.text}>
                  {item.snapshot.document.text}
                </span>
                {item.status === "uncertain" && (
                  <QueueAction
                    label={t("chat.append.reconcile")}
                    disabled={isDispatching}
                    onClick={() => void coordinator.reconcile().catch(reportActionError)}
                  >
                    <ArrowsClockwiseIcon size={14} />
                  </QueueAction>
                )}
                {(item.status === "accepted" || item.requeueable) && item.terminal && (
                  <QueueAction
                    label={t("chat.append.requeue")}
                    disabled={isDispatching}
                    onClick={() => {
                      if (!coordinator.requeueSteer(item.id)) toast.info(t("chat.append.full"));
                    }}
                  >
                    <ArrowCounterClockwiseIcon size={14} />
                  </QueueAction>
                )}
              </li>
            ))}
          </ul>
        )}
        {(pauseReason || pauseLabel) && items.length > 0 && (
          <div className="flex h-8 items-center gap-2 px-3 text-[11px] text-muted-foreground">
            <span className="min-w-0 flex-1 truncate">
              {pauseLabel ?? t(`chat.append.pause.${pauseReason}`)}
            </span>
            <Button
              variant="ghost"
              size="sm"
              className="h-6 shrink-0 px-2 text-[11px]"
              disabled={isWorking || isDispatching}
              onClick={() => void coordinator.resume().catch(reportActionError)}
            >
              {t("chat.append.resume")}
            </Button>
          </div>
        )}
        {items.length === 1 && <ul>{row(items[0])}</ul>}
        {items.length > 1 && (
          <Accordion
            type="single"
            collapsible
            value={expanded || editing ? "queue" : ""}
            onValueChange={(value) => setExpanded(value === "queue")}
          >
            <AccordionItem value="queue" className="border-0">
              <AccordionTrigger
                disabled={Boolean(editing)}
                className="h-9 gap-2 px-3 py-0 text-xs font-normal hover:no-underline [&>svg]:size-3"
              >
                <span className="flex min-w-0 flex-1 items-center gap-2">
                  <ChatCircleIcon size={14} className="text-muted-foreground" aria-hidden="true" />
                  {t("chat.append.queueCount", { count: items.length })}
                </span>
              </AccordionTrigger>
              <AccordionContent className="pb-0">
                <ul>{items.map(row)}</ul>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        )}
      </div>
    </TooltipProvider>
  );
}
