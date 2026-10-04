import { ChatCircleIcon, MapPinIcon } from "@phosphor-icons/react";
import type { ReviewAnchor, ReviewComment, ReviewThread } from "@repo/shared";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router";
import type { Editor } from "tldraw";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import type { ProjectReview } from "@/hooks/use-project-review";
import { useSession } from "@/lib/auth-client";
import { createReviewAnchor, focusReviewAnchor, resolveReviewAnchor } from "@/lib/review-anchors";
import {
  clearReviewDraft,
  type ReviewDraft,
  readRetainedReviewDrafts,
  readReviewDraft,
  writeReviewDraft,
} from "@/lib/review-drafts";
import { ROUTES } from "@/lib/routes";
import { ReviewAnchors } from "./review-presence";

function useDraft(key: string, initialBody = "", anonymousKey?: string) {
  const [state, setState] = useState(() => ({
    key,
    draft: readReviewDraft(key, initialBody, anonymousKey),
  }));
  const draft = state.key === key ? state.draft : readReviewDraft(key, initialBody, anonymousKey);
  const update = (value: ReviewDraft) => {
    setState({ key, draft: value });
    writeReviewDraft(key, value);
  };
  const clear = () => {
    clearReviewDraft(key);
  };
  return [draft, update, clear] as const;
}
function CommentComposer({
  projectId,
  review,
  threadId,
  anchor,
  editing,
  onDone,
}: {
  projectId: string;
  review: ProjectReview;
  threadId?: string;
  anchor?: ReviewAnchor;
  editing?: ReviewComment;
  onDone?: () => void;
}) {
  const { t } = useTranslation("review");
  const navigate = useNavigate();
  const location = useLocation();
  const { data: session } = useSession();
  const target = editing?.id ?? threadId ?? "new";
  const [draft, setDraft, clearDraft] = useDraft(
    `review-draft:${projectId}:${session?.user.id ?? "anonymous"}:${target}`,
    editing?.body,
    session?.user.id ? `review-draft:${projectId}:anonymous:${target}` : undefined,
  );
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const body = draft.body;
  const effectiveAnchor = draft.locked ? draft.anchor : (anchor ?? draft.anchor);
  const canSend = review.connection === "connected" && review.data?.viewer.canComment;
  const send = async () => {
    if (!canSend || busy || !body.trim() || (!threadId && !editing && !effectiveAnchor)) return;
    const submitted = { ...draft, body, anchor: effectiveAnchor, locked: true };
    setDraft(submitted);
    setBusy(true);
    setFailed(false);
    try {
      if (editing) await review.editComment(editing.id, body);
      else
        await review.addComment({
          body,
          clientMutationId: draft.clientMutationId,
          threadId,
          anchor: effectiveAnchor,
        });
      if (editing) clearDraft();
      else setDraft({ body: "", clientMutationId: crypto.randomUUID() });
      onDone?.();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-2">
      <Textarea
        aria-label={t(editing ? "editComment" : "draft")}
        maxLength={5000}
        value={body}
        readOnly={busy || draft.locked || review.connection === "ended"}
        placeholder={t("writeComment")}
        onChange={(event) =>
          setDraft({ ...draft, body: event.target.value, anchor: effectiveAnchor })
        }
      />
      <p className="text-xs text-muted-foreground">{t("commentVisibility")}</p>
      {failed && (
        <p role="alert" className="text-xs text-destructive">
          {t("sendFailed")}
        </p>
      )}
      {review.connection === "ended" && (
        <p className="text-xs text-muted-foreground">{t("draftRetained")}</p>
      )}
      {!review.data?.viewer.canComment && review.connection === "connected" ? (
        <Button
          size="sm"
          onClick={() => {
            setDraft({ ...draft, body, anchor: effectiveAnchor });
            navigate(ROUTES.LOGIN, { state: { from: location } });
          }}
        >
          {t("loginToComment")}
        </Button>
      ) : (
        <Button
          size="sm"
          disabled={!canSend || busy || !body.trim() || (!threadId && !editing && !effectiveAnchor)}
          onClick={() => void send()}
        >
          {t(draft.locked && !busy ? "retry" : "send")}
        </Button>
      )}
    </div>
  );
}
function CommentItem({
  comment,
  review,
  projectId,
}: {
  comment: ReviewComment;
  review: ProjectReview;
  projectId: string;
}) {
  const { t } = useTranslation("review");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const own = review.data?.viewer.id === comment.author.id;
  const canDelete = own || review.data?.viewer.isOwner;
  const remove = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await review.deleteComment(comment.id);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-1 py-2">
      <p className="text-xs font-medium">{comment.author.name}</p>
      {editing ? (
        <CommentComposer
          key={comment.id}
          projectId={projectId}
          review={review}
          editing={comment}
          onDone={() => setEditing(false)}
        />
      ) : (
        <p className="whitespace-pre-wrap break-words text-sm text-foreground">
          {comment.deleted ? t("deletedComment") : comment.body}
        </p>
      )}
      {!comment.deleted && (
        <div className="flex gap-2">
          {own && (
            <Button
              size="sm"
              variant="ghost"
              disabled={review.connection !== "connected"}
              onClick={() => setEditing((value) => !value)}
            >
              {t(editing ? "cancel" : "edit")}
            </Button>
          )}
          {canDelete && (
            <Button
              size="sm"
              variant="ghost"
              disabled={busy || review.connection !== "connected"}
              onClick={() => void remove()}
            >
              {t("delete")}
            </Button>
          )}
        </div>
      )}
      {failed && (
        <p role="alert" className="text-xs text-destructive">
          {t("actionFailed")}
        </p>
      )}
    </div>
  );
}
function ThreadItem({
  thread,
  review,
  projectId,
  selected,
  onSelect,
  onLocate,
  objectDeleted,
}: {
  thread: ReviewThread;
  review: ProjectReview;
  projectId: string;
  selected: boolean;
  onSelect: () => void;
  onLocate: () => void;
  objectDeleted: boolean;
}) {
  const { t } = useTranslation("review");
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const canResolve = review.data?.viewer.isOwner || review.data?.viewer.id === thread.authorId;
  const resolve = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await review.resolveThread(thread.id, !thread.resolved);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <article className="border-b border-border py-3">
      {objectDeleted && <p className="text-xs text-muted-foreground">{t("objectDeleted")}</p>}
      <div className="flex items-center justify-between gap-2">
        <Button size="sm" variant="ghost" onClick={onLocate}>
          <MapPinIcon />
          {t("locate")}
        </Button>
        {canResolve && (
          <Button
            size="sm"
            variant="ghost"
            disabled={busy || review.connection !== "connected"}
            onClick={() => void resolve()}
          >
            {t(thread.resolved ? "reopen" : "resolve")}
          </Button>
        )}
      </div>
      {thread.comments.map((comment) => (
        <CommentItem key={comment.id} comment={comment} review={review} projectId={projectId} />
      ))}
      {failed && (
        <p role="alert" className="text-xs text-destructive">
          {t("actionFailed")}
        </p>
      )}
      {selected ? (
        <CommentComposer
          key={thread.id}
          projectId={projectId}
          threadId={thread.id}
          review={review}
        />
      ) : (
        <Button size="sm" variant="ghost" onClick={onSelect}>
          {t("reply")}
        </Button>
      )}
    </article>
  );
}
function RetainedDrafts({ projectId }: { projectId: string }) {
  const { t } = useTranslation("review");
  const { data: session } = useSession();
  const [drafts] = useState(() => readRetainedReviewDrafts(projectId, session?.user.id));
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">{t("draftRetained")}</p>
      {drafts.map((draft) => (
        <Textarea key={draft.key} aria-label={t("draft")} value={draft.body} readOnly />
      ))}
    </div>
  );
}
export function ReviewComments({
  editor,
  projectId,
  review,
  open,
  onOpenChange,
  onPick,
  onLocate,
  anchor,
  selectedThread,
  onSelectThread,
  isMobile,
  restoreFocus,
}: {
  editor: Editor | null;
  projectId: string;
  review: ProjectReview;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPick: () => void;
  onLocate: (thread: ReviewThread, closePanel: boolean) => void;
  anchor?: ReviewAnchor;
  selectedThread?: string;
  onSelectThread: (id: string | undefined) => void;
  isMobile: boolean;
  restoreFocus: boolean;
}) {
  const { t } = useTranslation("review");
  const [tab, setTab] = useState("open");
  const previousFocus = useRef<HTMLElement | null>(null);
  const threads = (review.data?.threads ?? []).filter(
    (thread) => thread.resolved === (tab === "resolved"),
  );
  return (
    <Sheet open={open} onOpenChange={onOpenChange} modal={isMobile}>
      <SheetContent
        className="z-500 flex w-full max-w-full flex-col overflow-y-auto overscroll-contain md:max-w-sm"
        overlayClassName={isMobile ? "z-499" : "hidden"}
        onInteractOutside={(event) => {
          if (!isMobile) event.preventDefault();
        }}
        onOpenAutoFocus={() => {
          previousFocus.current =
            document.activeElement instanceof HTMLElement ? document.activeElement : null;
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (restoreFocus && previousFocus.current?.isConnected) previousFocus.current.focus();
        }}
      >
        <SheetHeader>
          <SheetTitle className="pr-6">{t("comments")}</SheetTitle>
          <SheetDescription>{t("commentVisibility")}</SheetDescription>
        </SheetHeader>
        {review.connection === "disconnected" && (
          <p role="status" className="text-xs text-muted-foreground">
            {t("disconnected")}
          </p>
        )}
        {review.connection === "ended" ? (
          <RetainedDrafts projectId={projectId} />
        ) : (
          <>
            <Tabs value={tab} onValueChange={setTab}>
              <TabsList>
                <TabsTrigger value="open">{t("unresolved")}</TabsTrigger>
                <TabsTrigger value="resolved">{t("resolved")}</TabsTrigger>
              </TabsList>
            </Tabs>
            <Button
              variant="outline"
              size="sm"
              disabled={review.connection !== "connected"}
              onClick={onPick}
            >
              <ChatCircleIcon />
              {t("newComment")}
            </Button>
            {!selectedThread && (
              <CommentComposer
                key={`new:${anchor?.x}:${anchor?.y}`}
                projectId={projectId}
                review={review}
                anchor={anchor}
              />
            )}
            {threads.length === 0 && (
              <p className="text-sm text-muted-foreground">{t("noComments")}</p>
            )}
            {threads.map((thread) => (
              <ThreadItem
                key={thread.id}
                thread={thread}
                review={review}
                projectId={projectId}
                objectDeleted={Boolean(
                  editor && resolveReviewAnchor(editor, thread.anchor).deleted,
                )}
                selected={thread.id === selectedThread}
                onSelect={() => onSelectThread(thread.id)}
                onLocate={() => onLocate(thread, isMobile)}
              />
            ))}
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

export function ReviewCommentControls({
  projectId,
  review,
  editor,
  onLocate,
}: {
  projectId: string;
  review: ProjectReview;
  editor: Editor | null;
  onLocate?: () => void;
}) {
  const { t } = useTranslation("review");
  const [open, setOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(() => window.matchMedia("(max-width: 767px)").matches);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const update = () => setIsMobile(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const [picking, setPicking] = useState(false);
  const [anchor, setAnchor] = useState<ReviewAnchor>();
  const [selected, setSelected] = useState<string | undefined>(() => {
    try {
      return sessionStorage.getItem(`review-thread:${projectId}`) ?? undefined;
    } catch {
      return undefined;
    }
  });
  const select = (id: string | undefined) => {
    setSelected(id);
    try {
      if (id) sessionStorage.setItem(`review-thread:${projectId}`, id);
      else sessionStorage.removeItem(`review-thread:${projectId}`);
    } catch {
      /* Keep local selection. */
    }
  };
  const locate = (thread: ReviewThread) => {
    onLocate?.();
    if (editor) focusReviewAnchor(editor, thread.anchor);
    select(thread.id);
    setOpen(true);
  };
  useEffect(() => {
    if (!picking) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPicking(false);
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [picking]);
  const count = review.data?.threads.filter((thread) => !thread.resolved).length ?? 0;
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="h-10 rounded-full bg-popover/75 px-3 backdrop-blur-md"
        title={t("comments")}
        aria-label={t("commentsCount", { count })}
        onClick={() => setOpen(true)}
      >
        <ChatCircleIcon />
        {count > 0 && count}
      </Button>
      <ReviewAnchors
        editor={review.connection === "ended" ? null : editor}
        threads={review.data?.threads ?? []}
        onSelect={locate}
      />
      <ReviewComments
        editor={editor}
        projectId={projectId}
        review={review}
        open={open}
        onOpenChange={setOpen}
        isMobile={isMobile}
        restoreFocus={!picking}
        anchor={anchor}
        selectedThread={selected}
        onSelectThread={select}
        onLocate={(thread, closePanel) => {
          onLocate?.();
          if (editor) {
            focusReviewAnchor(editor, thread.anchor);
            const point = resolveReviewAnchor(editor, thread.anchor);
            if (point.deleted) setAnchor(undefined);
          }
          if (closePanel) setOpen(false);
        }}
        onPick={() => {
          onLocate?.();
          setOpen(false);
          setPicking(true);
        }}
      />
      {picking && review.connection === "connected" && editor && (
        <>
          <button
            type="button"
            className="fixed inset-0 z-400 cursor-crosshair bg-background/10"
            aria-label={t("pickLocationKeyboard")}
            ref={(element) => element?.focus()}
            onClick={(event) => {
              if (event.detail !== 0) return;
              const point = editor.getViewportPageBounds().center;
              setAnchor(createReviewAnchor(editor, point));
              select(undefined);
              setPicking(false);
              setOpen(true);
            }}
            onPointerDown={(event) => {
              event.preventDefault();
              event.stopPropagation();
              const point = editor.screenToPage({ x: event.clientX, y: event.clientY });
              setAnchor(createReviewAnchor(editor, point));
              select(undefined);
              setPicking(false);
              setOpen(true);
            }}
          />
          <Button
            className="fixed left-1/2 top-24 z-401 -translate-x-1/2"
            onClick={() => setPicking(false)}
          >
            {t("pickLocation")} · {t("cancel")}
          </Button>
        </>
      )}
    </>
  );
}
