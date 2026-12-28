import { PencilSimpleIcon, PlusIcon, SquaresFourIcon, TrashIcon } from "@phosphor-icons/react";
import type { FlowTemplatePayload, FlowTemplateSummary, NodeFlowDocument } from "@repo/shared";
import { MAX_FLOW_TEMPLATE_NODES } from "@repo/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { quietApi, unwrap } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import {
  applyNodeFlowTemplate,
  extractNodeFlowTemplate,
  getNodeFlowTemplateApplyErrorKey,
  resolveNodeFlowTemplateTargetIds,
} from "@/lib/node-flow-template";
import { hasOpenRadixOverlay } from "@/lib/overlay-keyboard";

import type { useNodeFlowEditor } from "@/pages/node-flow/use-node-flow-editor";

import { isComposingKey } from "./ime-keyboard";

type NodeFlowEditor = ReturnType<typeof useNodeFlowEditor>;

export interface NodeFlowTemplatesPanelProps {
  search?: string;
  disabled?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  document: NodeFlowDocument;
  editor: NodeFlowEditor;
  /** Group members prefill the "save selection" form (OR07); consumed once per nonce. */
  createIntent?: { name: string; nodeIds: string[]; nonce: number } | null;
}

interface TemplateDraft {
  canvasIds?: string[];
  /** `null` creates a template from the current selection; otherwise edits that template. */
  id: string | null;
  name: string;
  description: string;
}

const TEMPLATE_NAME_LIMIT = 80;
const TEMPLATE_DESCRIPTION_LIMIT = 500;

/**
 * The flow editor only lets the generation pipeline mutate `runs` (`editIdleNodeFlow` rejects run
 * changes), so template application restores nodes/edges/prompt parameters but drops run history.
 * Node media references stay; origin/history/preview references would dangle without their runs.
 */
function stripTemplateRuns(payload: FlowTemplatePayload): FlowTemplatePayload {
  return {
    ...payload,
    runs: [],
    nodes: payload.nodes.map((node) => {
      const { resultHistory: _resultHistory, resultPreview: _resultPreview, ...rest } = node;
      return { ...rest, origin: null };
    }),
  };
}

export function NodeFlowTemplatesPanel({
  open,
  onOpenChange,
  document,
  editor,
  createIntent,
  search = "",
  disabled = false,
}: NodeFlowTemplatesPanelProps) {
  const { t, i18n } = useTranslation("nodeFlow");
  const client = useQueryClient();
  const { data: session, isPending: sessionPending } = useSession();
  const ownerId = !sessionPending && session?.user.id ? session.user.id : null;
  const active = open && ownerId !== null;
  const [draft, setDraft] = useState<TemplateDraft | null>(null);
  const [intentForm, setIntentForm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const live = useRef({ mounted: true, open, disabled });
  const consumedIntentNonce = useRef<number | null>(null);
  live.current.open = open;
  live.current.disabled = disabled;
  useEffect(() => {
    live.current.mounted = true;
    return () => {
      live.current.mounted = false;
    };
  }, []);
  useEffect(() => {
    if (!open || !createIntent || consumedIntentNonce.current === createIntent.nonce) return;
    consumedIntentNonce.current = createIntent.nonce;
    setIntentForm(true);
    setDraft((current) => current ?? { id: null, name: createIntent.name, description: "" });
  }, [open, createIntent]);
  const templates = useQuery({
    queryKey: ["flow-templates", "list", ownerId],
    enabled: active,
    retry: false,
    networkMode: "always",
    queryFn: ({ signal }) =>
      unwrap(quietApi.api["flow-templates"].list.$post({ json: {} }, { init: { signal } })),
  });
  const items = active
    ? templates.data?.items.filter((item) =>
        `${item.name} ${item.description}`.toLowerCase().includes(search.trim().toLowerCase()),
      )
    : undefined;
  const language = i18n.resolvedLanguage ?? i18n.language ?? "en";
  const dateTimeFormatter = new Intl.DateTimeFormat(language, {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const formatUpdatedAt = (value: string) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : dateTimeFormatter.format(date);
  };
  const busy = disabled || saving || deleting || applyingId !== null;
  const changeOpen = (next: boolean) => {
    if (!next) {
      setDraft(null);
      setIntentForm(false);
      setDeleteTarget(null);
    }
    onOpenChange(next);
  };
  const describeExtractError = (error: unknown) => {
    if (error instanceof Error && error.message === "Select nodes first")
      return t("template.selectNodesFirst");
    if (error instanceof Error && error.message === "Template is too large")
      return t("template.saveTooLarge");
    if (error instanceof Error && error.message) return error.message;
    return t("saveFailed");
  };
  const startCreate = () => {
    if (editor.selectedIds.length === 0) {
      toast.error(t("template.selectNodesFirst"));
      return;
    }
    setIntentForm(false);
    setDraft({ id: null, name: "", description: "" });
  };
  const startRename = (template: FlowTemplateSummary) => {
    setIntentForm(false);
    setDeleteTarget(null);
    setDraft({ id: template.id, name: template.name, description: template.description });
  };
  const updateDraft = (patch: Partial<Omit<TemplateDraft, "id">>) =>
    setDraft((current) => (current ? { ...current, ...patch } : current));
  // A group-save intent keeps its member ids only for the form it opened; a later
  // "Save selection as template" must use the live selection.
  const targetIds = resolveNodeFlowTemplateTargetIds({
    formOpen: draft?.id === null,
    intentActive: intentForm,
    intentNodeIds: createIntent?.nodeIds,
    selectedIds: draft?.canvasIds ?? editor.selectedIds,
  });
  const canSave =
    !!draft &&
    (draft.id !== null || targetIds.length > 0) &&
    draft.name.trim().length > 0 &&
    draft.name.trim().length <= TEMPLATE_NAME_LIMIT &&
    draft.description.trim().length <= TEMPLATE_DESCRIPTION_LIMIT &&
    !busy;
  const saveDraft = async () => {
    if (!draft || !canSave) return;
    setSaving(true);
    try {
      if (draft.id) {
        await unwrap(
          quietApi.api["flow-templates"].update.$post({
            json: {
              id: draft.id,
              name: draft.name.trim(),
              description: draft.description.trim(),
            },
          }),
        );
      } else {
        let payload: ReturnType<typeof extractNodeFlowTemplate>;
        try {
          payload = extractNodeFlowTemplate(document, targetIds);
        } catch (error) {
          if (live.current.mounted) toast.error(describeExtractError(error));
          return;
        }
        await unwrap(
          quietApi.api["flow-templates"].create.$post({
            json: {
              name: draft.name.trim(),
              description: draft.description.trim() || undefined,
              payload,
            },
          }),
        );
      }
      if (!live.current.mounted) return;
      toast.success(t("template.saved"));
      setDraft(null);
      setIntentForm(false);
      await client.invalidateQueries({ queryKey: ["flow-templates"] });
    } catch {
      if (live.current.mounted) toast.error(t("saveFailed"));
    } finally {
      if (live.current.mounted) setSaving(false);
    }
  };
  const applyPayload = (payload: FlowTemplatePayload) => {
    const prepared = stripTemplateRuns(payload);
    const anchor = editor.viewportCenter();
    try {
      // Validate against the rendered document before touching the editor commit path.
      applyNodeFlowTemplate(document, prepared, anchor);
    } catch (error) {
      toast.error(t(getNodeFlowTemplateApplyErrorKey(error)));
      return false;
    }
    // One commit applies the whole template (nodes/edges) as a single undo step.
    const accepted = editor.commit(
      (current) => applyNodeFlowTemplate(current, prepared, anchor).document,
    );
    if (!accepted) {
      toast.error(t("template.applyFailed"));
      return false;
    }

    changeOpen(false);
    return true;
  };
  const applyTemplate = async (id: string) => {
    if (busy) return;
    setApplyingId(id);
    try {
      const detail = await unwrap(quietApi.api["flow-templates"].get.$post({ json: { id } }));
      if (!live.current.mounted || !live.current.open || live.current.disabled) return;
      applyPayload(detail.payload);
    } catch {
      if (live.current.mounted) toast.error(t("template.applyFailed"));
    } finally {
      if (live.current.mounted) setApplyingId(null);
    }
  };
  const removeTemplate = async (id: string) => {
    if (deleting) return;
    setDeleting(true);
    try {
      await unwrap(quietApi.api["flow-templates"].delete.$post({ json: { id } }));
      if (!live.current.mounted) return;
      toast.success(t("template.deleted"));
      setDeleteTarget(null);
      await client.invalidateQueries({ queryKey: ["flow-templates"] });
    } catch {
      if (live.current.mounted) toast.error(t("saveFailed"));
    } finally {
      if (live.current.mounted) setDeleting(false);
    }
  };

  const canSelectAll =
    document.nodes.length > 0 && document.nodes.length <= MAX_FLOW_TEMPLATE_NODES;
  const saveSelection = (
    <Button
      type="button"
      variant="ghost"
      className="text-xs"
      size="sm"
      disabled={busy}
      onClick={startCreate}
    >
      <PlusIcon aria-hidden />
      {t("template.saveSelection")}
    </Button>
  );
  const listView = (
    <>
      <div className="space-y-2">
        {editor.selectedIds.length > 0 && !!items?.length && saveSelection}
        {(sessionPending || (active && templates.isPending)) && (
          <p className="py-8 text-center text-sm text-muted-foreground">{t("template.loading")}</p>
        )}
        {active && templates.isError && (
          <div className="flex items-center justify-center gap-3 py-8 text-sm">
            <span role="alert">{t("template.loadFailed")}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void templates.refetch()}
            >
              {t("template.retry")}
            </Button>
          </div>
        )}
        {active && templates.isSuccess && (items?.length ?? 0) === 0 && (
          <div className="flex flex-col items-center gap-2 px-3 py-12 text-center">
            <SquaresFourIcon className="mb-1 size-6 text-muted-foreground" />
            <p className="text-[13px] font-medium">
              {t(search ? "library.noResults" : "template.empty")}
            </p>
            {!search && (
              <>
                <p className="text-xs leading-5 text-muted-foreground">{t("template.emptyHint")}</p>
                {editor.selectedIds.length ? (
                  saveSelection
                ) : (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="mt-1 text-xs"
                    disabled={busy}
                    onClick={() => {
                      if (!canSelectAll) {
                        changeOpen(false);
                        return;
                      }
                      setIntentForm(false);
                      setDraft({
                        id: null,
                        name: "",
                        description: "",
                        canvasIds: document.nodes.map((n) => n.id),
                      });
                    }}
                  >
                    {t(canSelectAll ? "template.useCanvas" : "library.back")}
                  </Button>
                )}
              </>
            )}
          </div>
        )}
        <ul className="mt-3 flex flex-col gap-2">
          {(items ?? []).map((template) => (
            <li
              key={template.id}
              className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card/60 p-2.5"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                <SquaresFourIcon aria-hidden className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{template.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {t("template.nodeCount", { count: template.nodeCount })}
                  {template.description ? ` · ${template.description}` : ""}
                  {` · ${formatUpdatedAt(template.updatedAt)}`}
                </p>
              </div>
              {deleteTarget === template.id ? (
                <div className="flex w-full flex-wrap items-center gap-1.5">
                  <p className="w-full text-xs text-muted-foreground">
                    {t("template.deleteConfirm")}
                  </p>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={deleting}
                    onClick={() => setDeleteTarget(null)}
                  >
                    {t("template.cancel")}
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    disabled={deleting}
                    onClick={() => void removeTemplate(template.id)}
                  >
                    {t("template.delete")}
                  </Button>
                </div>
              ) : (
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={busy}
                    onClick={() => void applyTemplate(template.id)}
                  >
                    {t("template.apply")}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-7"
                    aria-label={t("template.rename")}
                    disabled={busy}
                    onClick={() => startRename(template)}
                  >
                    <PencilSimpleIcon aria-hidden className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-7"
                    aria-label={t("template.delete")}
                    disabled={busy}
                    onClick={() => setDeleteTarget(template.id)}
                  >
                    <TrashIcon aria-hidden className="size-4" />
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
    </>
  );

  const formView = draft && (
    <form
      className="flex min-h-0 flex-1 flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void saveDraft();
      }}
    >
      <div>
        <label htmlFor="nf-template-name" className="mb-1 block text-xs text-muted-foreground">
          {t("template.name")}
        </label>
        <Input
          id="nf-template-name"
          className="h-9 rounded-xl bg-muted/40 px-3 text-[13px] md:text-[13px] focus-visible:ring-1 focus-visible:ring-foreground/30 focus-visible:ring-offset-0"
          autoFocus
          value={draft.name}
          maxLength={TEMPLATE_NAME_LIMIT}
          aria-label={t("template.name")}
          placeholder={t("template.namePlaceholder")}
          disabled={saving}
          onChange={(event) => updateDraft({ name: event.target.value })}
        />
      </div>
      <div>
        <label
          htmlFor="nf-template-description"
          className="mb-1 block text-xs text-muted-foreground"
        >
          {t("template.description")}
        </label>
        <Textarea
          id="nf-template-description"
          value={draft.description}
          maxLength={TEMPLATE_DESCRIPTION_LIMIT}
          aria-label={t("template.description")}
          placeholder={t("template.descriptionPlaceholder")}
          disabled={saving}
          className="min-h-20 rounded-xl bg-muted/40 px-3 text-[13px] md:text-[13px] focus-visible:ring-1 focus-visible:ring-foreground/30 focus-visible:ring-offset-0"
          onChange={(event) => updateDraft({ description: event.target.value })}
        />
      </div>
      {!draft.id && (
        <p className="text-xs text-muted-foreground">
          {t("template.nodeCount", { count: targetIds.length })}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={saving}
          onClick={() => {
            setDraft(null);
            setIntentForm(false);
          }}
        >
          {t("template.cancel")}
        </Button>
        <Button type="submit" size="sm" disabled={!canSave}>
          {t("template.save")}
        </Button>
      </div>
    </form>
  );

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (
      event.key !== "Escape" ||
      event.repeat ||
      event.defaultPrevented ||
      isComposingKey(event.nativeEvent) ||
      hasOpenRadixOverlay() ||
      saving
    )
      return;
    event.preventDefault();
    // A form or delete confirmation steps back to the list before the panel closes.
    if (draft || deleteTarget) {
      event.currentTarget.closest<HTMLElement>('[role="tabpanel"]')?.focus({ preventScroll: true });
      setDraft(null);
      setIntentForm(false);
      setDeleteTarget(null);
      return;
    }
    changeOpen(false);
  };

  if (!open) return null;
  return (
    <fieldset className="min-w-0" aria-label={t("template.myTitle")} onKeyDown={handleKeyDown}>
      {draft && (
        <h3 className="mb-3 text-[13px] font-medium">
          {t(
            draft.id
              ? "template.rename"
              : draft.canvasIds
                ? "template.useCanvas"
                : "template.saveSelection",
          )}
        </h3>
      )}
      {draft ? formView : listView}
    </fieldset>
  );
}
