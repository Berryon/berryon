import { PencilSimpleIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react";
import type { FlowTemplatePayload, FlowTemplateSummary, NodeFlowDocument } from "@repo/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { quietApi, unwrap } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import {
  filterNodeFlowPublicTemplates,
  getNodeFlowPublicTemplateFilterLabelKey,
  NODE_FLOW_BUILTIN_TEMPLATES,
  NODE_FLOW_PUBLIC_TEMPLATE_FILTERS,
  type NodeFlowBuiltinTemplate,
  type NodeFlowPublicTemplateFilter,
  summarizeNodeFlowTemplateTypes,
} from "@/lib/node-flow-builtin-templates";
import {
  applyNodeFlowTemplate,
  extractNodeFlowTemplate,
  getNodeFlowTemplateApplyErrorKey,
  resolveNodeFlowTemplateTargetIds,
} from "@/lib/node-flow-template";
import { buildNodeFlowTemplatePreview } from "@/lib/node-flow-template-preview";
import { hasOpenRadixOverlay, isEditableKeyboardTarget } from "@/lib/overlay-keyboard";
import type { useNodeFlowEditor } from "@/pages/node-flow/use-node-flow-editor";
import { FlowIcon } from "./flow-icons";
import { isComposingKey } from "./ime-keyboard";
import { NodeFlowTemplateLayoutPreview } from "./template-layout-preview";
import {
  formatNodeFlowTemplateTypeSummary,
  NodeFlowTemplateTypePreview,
} from "./template-type-preview";
import { nodeFlowWheelGuard } from "./wheel-guard";
import "./templates.css";

type NodeFlowEditor = ReturnType<typeof useNodeFlowEditor>;

interface NodeFlowTemplatesPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  document: NodeFlowDocument;
  editor: NodeFlowEditor;
  /** Group members prefill the "save selection" form (OR07); consumed once per nonce. */
  createIntent?: { name: string; nodeIds: string[]; nonce: number } | null;
}

interface TemplateDraft {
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

/**
 * Flow template library (matrix AS12/AS13/AS14/OR07 UI), docked on the left next to the rail.
 *
 * Reads and writes templates through the API only. The canvas document is read for extracting a
 * selection and written only when applying a template: one `editor.commit` inserts the template
 * nodes/edges/runs, so applying stays a single undo step. No generation, asset or credit changes.
 */
export function NodeFlowTemplatesPanel({
  open,
  onOpenChange,
  document,
  editor,
  createIntent,
}: NodeFlowTemplatesPanelProps) {
  const { t, i18n } = useTranslation("nodeFlow");
  const titleId = useId();
  const panelRef = useRef<HTMLElement>(null);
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
  const [publicCategory, setPublicCategory] = useState<NodeFlowPublicTemplateFilter>("all");
  const live = useRef({ mounted: true, open });
  const consumedIntentNonce = useRef<number | null>(null);
  live.current.open = open;
  useEffect(() => {
    live.current.mounted = true;
    return () => {
      live.current.mounted = false;
    };
  }, []);
  // Opening moves focus into the panel so Escape closes it right away.
  useEffect(() => {
    if (open) panelRef.current?.focus();
  }, [open]);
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
  const publicTemplatesQuery = useQuery({
    queryKey: ["flow-templates", "public"],
    enabled: open,
    retry: false,
    networkMode: "always",
    queryFn: ({ signal }) =>
      unwrap(quietApi.api["flow-templates"].public.$post({ json: {} }, { init: { signal } })),
  });
  // The curated local list keeps the section usable while the request loads or if it fails.
  const publicTemplates = publicTemplatesQuery.data?.items ?? NODE_FLOW_BUILTIN_TEMPLATES;
  const filteredPublicTemplates = filterNodeFlowPublicTemplates(publicTemplates, publicCategory);
  const items = active ? templates.data?.items : undefined;
  const language = i18n.resolvedLanguage ?? i18n.language ?? "en";
  const dateTimeFormatter = new Intl.DateTimeFormat(language, {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const formatUpdatedAt = (value: string) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : dateTimeFormatter.format(date);
  };
  const busy = saving || deleting || applyingId !== null;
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
    selectedIds: editor.selectedIds,
  });
  const canSave =
    !!draft &&
    targetIds.length > 0 &&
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
  const applyPayload = (payload: FlowTemplatePayload, successMessage?: string) => {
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
    if (successMessage) toast.success(successMessage);
    // My templates keep closing without a toast; public templates pass an explicit success copy.
    changeOpen(false);
    return true;
  };
  const applyTemplate = async (id: string) => {
    if (busy) return;
    setApplyingId(id);
    try {
      const detail = await unwrap(quietApi.api["flow-templates"].get.$post({ json: { id } }));
      if (!live.current.mounted) return;
      applyPayload(detail.payload);
    } catch {
      if (live.current.mounted) toast.error(t("template.applyFailed"));
    } finally {
      if (live.current.mounted) setApplyingId(null);
    }
  };
  const applyBuiltinTemplate = async (template: NodeFlowBuiltinTemplate) => {
    if (busy) return;
    setApplyingId(template.id);
    try {
      // Let the applying label paint before the synchronous undoable commit runs.
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      if (!live.current.mounted || !live.current.open) return;
      applyPayload(template.payload, t("template.publicApplied"));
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

  const typeLabels = {
    image: t("nodeSearch.typeImage"),
    video: t("nodeSearch.typeVideo"),
    text: t("nodeSearch.typeText"),
    audio: t("nodeSearch.typeAudio"),
  };
  const renderTemplatePreview = (template: NodeFlowBuiltinTemplate) => {
    const counts = summarizeNodeFlowTemplateTypes(template.payload.nodes);
    return (
      <NodeFlowTemplateTypePreview
        counts={counts}
        labels={typeLabels}
        ariaLabel={t("template.previewTypes", {
          summary: formatNodeFlowTemplateTypeSummary(counts, typeLabels),
        })}
      />
    );
  };
  const listView = (
    <>
      <div className="mt-1 min-h-0 flex-1 overflow-y-auto">
        <section aria-label={t("template.publicTitle")}>
          <p className="text-sm font-medium">{t("template.publicTitle")}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{t("template.publicHint")}</p>
          <fieldset
            className="mt-2 flex flex-wrap gap-1.5 border-0 p-0"
            aria-label={t("template.publicTitle")}
          >
            {NODE_FLOW_PUBLIC_TEMPLATE_FILTERS.map((filter) => (
              <Button
                key={filter}
                type="button"
                size="sm"
                variant={publicCategory === filter ? "secondary" : "ghost"}
                aria-pressed={publicCategory === filter}
                onClick={() => setPublicCategory(filter)}
              >
                {t(getNodeFlowPublicTemplateFilterLabelKey(filter))}
              </Button>
            ))}
          </fieldset>
          <ul className="mt-2 flex flex-col gap-2">
            {filteredPublicTemplates.map((template) => (
              <li
                key={template.id}
                className="flex items-center gap-3 rounded-xl border border-border bg-card/60 p-2.5"
              >
                <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-lg bg-muted text-muted-foreground">
                  <NodeFlowTemplateLayoutPreview
                    preview={buildNodeFlowTemplatePreview(template.payload)}
                    label={t("template.previewLayout", { name: t(template.nameKey) })}
                  />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex min-w-0 items-center gap-2 text-sm font-medium">
                    <span className="truncate">{t(template.nameKey)}</span>
                    <span className="shrink-0 rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground">
                      {t(template.categoryKey)}
                    </span>
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {t("template.nodeCount", { count: template.payload.nodes.length })}
                    {` · ${t(template.descriptionKey)}`}
                  </p>
                  {renderTemplatePreview(template)}
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  onClick={() => void applyBuiltinTemplate(template)}
                >
                  {applyingId === template.id ? t("template.loading") : t("template.apply")}
                </Button>
              </li>
            ))}
          </ul>
        </section>
        <div className="mt-4 flex items-center justify-between gap-2">
          <p className="text-sm font-medium">{t("template.myTitle")}</p>
          <Button type="button" size="sm" disabled={busy} onClick={startCreate}>
            <PlusIcon aria-hidden className="size-4" />
            {t("template.saveSelection")}
          </Button>
        </div>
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
          <div className="py-8 text-center">
            <p className="text-sm text-foreground">{t("template.empty")}</p>
            <p className="mt-1 text-xs text-muted-foreground">{t("template.emptyHint")}</p>
          </div>
        )}
        <ul className="mt-3 flex flex-col gap-2">
          {(items ?? []).map((template) => (
            <li
              key={template.id}
              className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card/60 p-2.5"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                <FlowIcon name="templates" aria-hidden className="size-4" />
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
                <div className="flex shrink-0 items-center gap-1.5">
                  <p className="max-w-44 text-xs text-muted-foreground">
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
          className="min-h-20"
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
      isEditableKeyboardTarget(event.target) ||
      hasOpenRadixOverlay() ||
      saving
    )
      return;
    event.preventDefault();
    // A form or delete confirmation steps back to the list before the panel closes.
    if (draft || deleteTarget) {
      setDraft(null);
      setIntentForm(false);
      setDeleteTarget(null);
      return;
    }
    changeOpen(false);
  };

  if (!open) return null;
  return (
    <aside
      ref={(element) => {
        panelRef.current = element;
        return nodeFlowWheelGuard(element);
      }}
      tabIndex={-1}
      className="nf-templates nodrag nopan nowheel"
      data-left-panel="templates"
      data-canvas-shortcuts="off"
      aria-labelledby={titleId}
      onKeyDown={handleKeyDown}
    >
      <div className="nf-templates-header">
        <h2 id={titleId}>
          {draft ? t(draft.id ? "template.rename" : "template.saveSelection") : t("template.title")}
        </h2>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t("close")}
          disabled={saving}
          onClick={() => changeOpen(false)}
        >
          <FlowIcon name="shortcut-close" aria-hidden className="size-4" />
        </Button>
      </div>
      <div className="nf-templates-body">{draft ? formView : listView}</div>
    </aside>
  );
}
