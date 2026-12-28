import {
  MagnifyingGlassIcon,
  PencilSimpleIcon,
  PlusIcon,
  TrashIcon,
  UserIcon,
} from "@phosphor-icons/react";
import { MAX_SUBJECT_REFS, type Subject, type SubjectRef } from "@repo/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { quietApi, unwrap } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { isComposingKey } from "@/lib/ime-keyboard";
import {
  MENTION_SUBJECT_CREATE_NAME_LIMIT,
  normalizeMentionSubjectCreateName,
} from "@/lib/mention-subject";
import { LibraryThumbnail } from "./library-media";
import { SubjectReferencePicker } from "./subject-reference-picker";
import { nodeFlowWheelGuard } from "./wheel-guard";

interface NodeFlowSubjectsDialogProps {
  embedded?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Image/video media currently on the canvas, offered by the reference picker. */
  canvasRefs: SubjectRef[];
  /** Opens a prefilled create draft (AS11 create from the @ mention picker). */
  createIntent?: { name: string; nonce: number } | null;
}

interface SubjectDraft {
  id: string | null;
  name: string;
  description: string;
  refs: SubjectRef[];
}

const SUBJECT_NAME_LIMIT = MENTION_SUBJECT_CREATE_NAME_LIMIT;
const SUBJECT_DESCRIPTION_LIMIT = 500;

function subjectsFromListResponse(value: unknown): Subject[] {
  if (!value || typeof value !== "object") return [];
  const items = (value as { items?: unknown }).items;
  return Array.isArray(items) ? (items as Subject[]) : [];
}

/**
 * Subject library dialog (matrix AS07/AS08/AS10 UI).
 *
 * Reads and writes subjects through the API only: the canvas document, media assets and generation
 * state stay untouched, and reference media is never uploaded or replaced here.
 */
export function NodeFlowSubjectsDialog({
  open,
  onOpenChange,
  canvasRefs,
  embedded = false,
  createIntent,
}: NodeFlowSubjectsDialogProps) {
  const { t } = useTranslation("nodeFlow");
  const client = useQueryClient();
  const { data: session, isPending: sessionPending } = useSession();
  const ownerId = !sessionPending && session?.user.id ? session.user.id : null;
  const active = open && ownerId !== null;
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState<SubjectDraft | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const [deleting, setDeleting] = useState(false);
  const live = useRef({ mounted: true });
  useEffect(() => {
    live.current.mounted = true;
    return () => {
      live.current.mounted = false;
    };
  }, []);
  const subjects = useQuery({
    queryKey: ["subjects", "list", ownerId],
    enabled: active,
    retry: false,
    networkMode: "always",
    queryFn: ({ signal }) =>
      unwrap(quietApi.api.subjects.list.$post({ json: {} }, { init: { signal } })).then(
        subjectsFromListResponse,
      ),
  });
  const items = active ? subjects.data : undefined;
  const query = search.trim().toLowerCase();
  const filtered = (items ?? []).filter((subject) =>
    query ? `${subject.name} ${subject.description}`.toLowerCase().includes(query) : true,
  );
  const changeOpen = (next: boolean) => {
    if (!next) {
      setDraft(null);
      setPickerOpen(false);
      setDeleteTarget(null);
      setSearch("");
    }
    onOpenChange(next);
  };
  const startCreate = () => setDraft({ id: null, name: "", description: "", refs: [] });
  // A mention-picker create intent pre-fills the create draft once per nonce exchange.
  useEffect(() => {
    if (!open || !createIntent) return;
    const name = normalizeMentionSubjectCreateName(createIntent.name);
    if (!name) return;
    setSearch("");
    setDraft({ id: null, name, description: "", refs: [] });
    // Radix opens the dialog before this prefilled draft mounts; focus the name input once it does.
    window.requestAnimationFrame(() => nameInputRef.current?.focus());
  }, [open, createIntent]);
  const startEdit = (subject: Subject) =>
    setDraft({
      id: subject.id,
      name: subject.name,
      description: subject.description,
      refs: [...subject.refs],
    });
  const updateDraft = (patch: Partial<Omit<SubjectDraft, "id">>) =>
    setDraft((current) => (current ? { ...current, ...patch } : current));
  const removeRef = (index: number) =>
    setDraft((current) =>
      current
        ? { ...current, refs: current.refs.filter((_, itemIndex) => itemIndex !== index) }
        : current,
    );
  const canSave =
    !!draft &&
    draft.name.trim().length > 0 &&
    draft.name.trim().length <= SUBJECT_NAME_LIMIT &&
    draft.description.trim().length <= SUBJECT_DESCRIPTION_LIMIT &&
    !saving;
  const save = async () => {
    if (!draft || !canSave) return;
    const input = {
      name: draft.name.trim(),
      description: draft.description.trim(),
      refs: draft.refs,
    };
    setSaving(true);
    try {
      if (draft.id) {
        await unwrap(quietApi.api.subjects.update.$post({ json: { id: draft.id, ...input } }));
      } else {
        await unwrap(quietApi.api.subjects.create.$post({ json: input }));
      }
      if (!live.current.mounted) return;
      toast.success(t("subject.saved"));
      setDraft(null);
      await client.invalidateQueries({ queryKey: ["subjects"] });
    } catch {
      if (live.current.mounted) toast.error(t("saveFailed"));
    } finally {
      if (live.current.mounted) setSaving(false);
    }
  };
  const remove = async (id: string) => {
    if (deleting) return;
    setDeleting(true);
    try {
      await unwrap(quietApi.api.subjects.delete.$post({ json: { id } }));
      if (!live.current.mounted) return;
      toast.success(t("subject.deleted"));
      setDeleteTarget(null);
      await client.invalidateQueries({ queryKey: ["subjects"] });
    } catch {
      if (live.current.mounted) toast.error(t("saveFailed"));
    } finally {
      if (live.current.mounted) setDeleting(false);
    }
  };

  const subjectCover = (subject: Subject) => {
    const [first] = subject.refs;
    return first ? (
      <LibraryThumbnail
        small
        src={first.url}
        mediaType={first.mediaType}
        className="size-12 shrink-0 rounded-lg"
      />
    ) : (
      <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
        <UserIcon aria-hidden className="size-5" />
      </span>
    );
  };
  const empty = active && subjects.isSuccess && !items?.length && !search;
  const createButton = (
    <Button type="button" size="sm" variant="secondary" className="text-xs" onClick={startCreate}>
      <PlusIcon aria-hidden />
      {t("subject.create")}
    </Button>
  );
  const listView = (
    <>
      {!empty && (
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <MagnifyingGlassIcon
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              value={search}
              aria-label={t("subject.searchPlaceholder")}
              placeholder={t("subject.searchPlaceholder")}
              className="h-9 rounded-xl bg-muted/40 px-3 text-[13px] md:text-[13px] focus-visible:ring-1 focus-visible:ring-foreground/30 focus-visible:ring-offset-0 pl-8"
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          {createButton}
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {(sessionPending || (active && subjects.isPending)) && (
          <p className="py-8 text-center text-sm text-muted-foreground">{t("library.loading")}</p>
        )}
        {active && subjects.isError && (
          <div className="flex items-center justify-center gap-3 py-8 text-sm">
            <span role="alert">{t("library.loadFailed")}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void subjects.refetch()}
            >
              {t("library.retry")}
            </Button>
          </div>
        )}
        {active && subjects.isSuccess && filtered.length === 0 && (
          <div className="flex flex-col items-center gap-2 px-2 py-12 text-center">
            <UserIcon className="mb-1 size-6 text-muted-foreground" />
            <p className="text-[13px] font-medium">
              {t(empty ? "subject.empty" : "library.noResults")}
            </p>
            {empty && (
              <>
                <p className="mb-1 text-xs leading-5 text-muted-foreground">
                  {t("subject.emptyHint")}
                </p>
                {createButton}
              </>
            )}
          </div>
        )}
        <ul className="flex flex-col gap-2">
          {filtered.map((subject) => (
            <li
              key={subject.id}
              className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card/60 p-2.5"
            >
              {subjectCover(subject)}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{subject.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {t("subject.refsCount", { count: subject.refs.length })}
                  {subject.description ? ` · ${subject.description}` : ""}
                </p>
              </div>
              {deleteTarget === subject.id ? (
                <div className="flex w-full flex-wrap items-center justify-end gap-1.5">
                  <p className="w-full text-left text-xs text-muted-foreground">
                    {t("subject.deleteConfirm")}
                  </p>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setDeleteTarget(null)}
                  >
                    {t("subject.cancel")}
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    disabled={deleting}
                    onClick={() => void remove(subject.id)}
                  >
                    {t("subject.delete")}
                  </Button>
                </div>
              ) : (
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-7"
                    aria-label={t("subject.edit")}
                    disabled={saving}
                    onClick={() => startEdit(subject)}
                  >
                    <PencilSimpleIcon aria-hidden className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-7"
                    aria-label={t("subject.delete")}
                    disabled={saving}
                    onClick={() => setDeleteTarget(subject.id)}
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
      className="flex min-h-0 min-w-0 flex-1 flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <div>
        <p className="mb-3 text-xs leading-5 text-muted-foreground">{t("subject.emptyHint")}</p>
        <label htmlFor="nf-subject-name" className="mb-1 block text-xs text-muted-foreground">
          {t("subject.name")}
        </label>
        <Input
          id="nf-subject-name"
          className="h-9 rounded-xl bg-muted/40 px-3 text-[13px] md:text-[13px] focus-visible:ring-1 focus-visible:ring-foreground/30 focus-visible:ring-offset-0"
          ref={nameInputRef}
          autoFocus
          value={draft.name}
          maxLength={SUBJECT_NAME_LIMIT}
          aria-label={t("subject.name")}
          placeholder={t("subject.namePlaceholder")}
          disabled={saving}
          onChange={(event) => updateDraft({ name: event.target.value })}
        />
      </div>
      <div>
        <label
          htmlFor="nf-subject-description"
          className="mb-1 block text-xs text-muted-foreground"
        >
          {t("subject.description")}
        </label>
        <Textarea
          id="nf-subject-description"
          value={draft.description}
          maxLength={SUBJECT_DESCRIPTION_LIMIT}
          aria-label={t("subject.description")}
          placeholder={t("subject.descriptionPlaceholder")}
          disabled={saving}
          className="min-h-20 rounded-xl bg-muted/40 px-3 text-[13px] md:text-[13px] focus-visible:ring-1 focus-visible:ring-foreground/30 focus-visible:ring-offset-0"
          onChange={(event) => updateDraft({ description: event.target.value })}
        />
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">
          {t("subject.refs")} · {draft.refs.length}/{MAX_SUBJECT_REFS}
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={saving}
          onClick={() => setPickerOpen(true)}
        >
          {draft.refs.length > 0 ? t("subject.editRefs") : t("subject.addRefs")}
        </Button>
      </div>
      {draft.refs.length > 1 && (
        <p className="text-xs text-muted-foreground">{t("subject.refsOrderHint")}</p>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {draft.refs.length === 0 ? null : (
          <ol className="flex flex-col gap-2">
            {draft.refs.map((ref, index) => (
              <li
                key={ref.mediaId}
                className="flex items-center gap-2 rounded-lg border border-border bg-card/60 p-2"
              >
                <span className="w-5 shrink-0 text-center text-xs text-muted-foreground">
                  {index + 1}
                </span>
                <LibraryThumbnail
                  small
                  src={ref.url}
                  mediaType={ref.mediaType}
                  className="size-10 shrink-0 rounded-md"
                />
                <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                  {t(ref.mediaType === "image" ? "media.image" : "media.video")}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={t("promptEditor.removeReference")}
                  disabled={saving}
                  onClick={() => removeRef(index)}
                >
                  {t("subject.cancel")}
                </Button>
              </li>
            ))}
          </ol>
        )}
      </div>
      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={saving}
          onClick={() => setDraft(null)}
        >
          {t("subject.cancel")}
        </Button>
        <Button type="submit" size="sm" disabled={!canSave}>
          {t("subject.save")}
        </Button>
      </div>
    </form>
  );

  const picker = (
    <>
      {" "}
      {draft && (
        <SubjectReferencePicker
          open={pickerOpen}
          onOpenChange={setPickerOpen}
          initialRefs={draft.refs}
          canvasRefs={canvasRefs}
          maxRefs={MAX_SUBJECT_REFS}
          onConfirm={(refs) => updateDraft({ refs })}
        />
      )}
    </>
  );
  if (embedded)
    return (
      <fieldset
        aria-label={t("subject.libraryTitle")}
        className="flex min-h-0 min-w-0 flex-1 flex-col gap-3"
        onKeyDown={(event) => {
          if (
            event.key !== "Escape" ||
            event.defaultPrevented ||
            event.repeat ||
            isComposingKey(event.nativeEvent) ||
            pickerOpen ||
            saving
          )
            return;
          if (draft || deleteTarget || search) {
            event.preventDefault();
            if (draft || deleteTarget)
              event.currentTarget
                .closest<HTMLElement>('[role="tabpanel"]')
                ?.focus({ preventScroll: true });
            setDraft(null);
            setDeleteTarget(null);
            setSearch("");
          }
        }}
      >
        {draft ? (
          <>
            <h3 className="text-[13px] font-medium">
              {t(draft.id ? "subject.edit" : "subject.create")}
            </h3>
            {formView}
          </>
        ) : (
          listView
        )}
        {picker}
      </fieldset>
    );
  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent
        ref={nodeFlowWheelGuard}
        hideCloseButton
        srDescription={t("subject.emptyHint")}
        className="nodrag nowheel flex h-[min(640px,86vh)] w-[560px] max-w-[calc(100vw-32px)] flex-col gap-0 rounded-2xl p-5"
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <DialogTitle className="flex items-center gap-2 text-sm font-semibold">
            <UserIcon aria-hidden className="size-4" />
            {draft ? t(draft.id ? "subject.edit" : "subject.create") : t("subject.libraryTitle")}
          </DialogTitle>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={saving}
            onClick={() => changeOpen(false)}
          >
            {t("close")}
          </Button>
        </div>
        {draft ? formView : listView}
        {picker}
      </DialogContent>
    </Dialog>
  );
}
