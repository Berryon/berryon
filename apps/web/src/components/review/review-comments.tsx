import { ChatCircleIcon, MapPinIcon, XIcon } from "@phosphor-icons/react";
import type { ReviewAnchor, ReviewComment, ReviewThread } from "@repo/shared";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router";
import type { Editor } from "tldraw";
import { create } from "zustand";
import { toggleCanvasCommentTool } from "@/components/canvas/canvas-comment-tool";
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
import { usePointerDrag } from "@/hooks/use-pointer-drag";
import type { ProjectReview } from "@/hooks/use-project-review";
import { useSession } from "@/lib/auth-client";
import { isComposingKey } from "@/lib/ime-keyboard";
import {
  createReviewAnchor,
  createReviewAnchorForRegion,
  focusReviewAnchor,
  resolveReviewAnchor,
} from "@/lib/review-anchors";
import {
  clearReviewDraft,
  type ReviewDraft,
  readRetainedReviewDrafts,
  readReviewDraft,
  writeReviewDraft,
} from "@/lib/review-drafts";
import { ROUTES } from "@/lib/routes";
import { useCanvasRailStore } from "@/stores/use-canvas-rail-store";
import { ReviewAnchors } from "./review-presence";

/**
 * The owner canvas keeps one review connection (in OwnerReviewControls); the Comments drawer
 * reads it from here instead of opening a second one.
 */
interface CanvasReviewState {
  projectId: string | null;
  review: ProjectReview | null;
  editor: Editor | null;
  selectedThread: string | undefined;
  publish: (projectId: string, review: ProjectReview, editor: Editor | null) => void;
  clear: (projectId: string) => void;
  selectThread: (id: string | undefined) => void;
}

const useCanvasReviewStore = create<CanvasReviewState>()((set, get) => ({
  projectId: null,
  review: null,
  editor: null,
  selectedThread: undefined,
  publish: (projectId, review, editor) => set({ projectId, review, editor }),
  clear: (projectId) => {
    if (get().projectId === projectId) set({ projectId: null, review: null, editor: null });
  },
  selectThread: (selectedThread) => set({ selectedThread }),
}));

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
        className="flex w-full max-w-full flex-col overflow-y-auto overscroll-contain md:max-w-sm"
        style={{ zIndex: 500 }}
        overlayClassName={isMobile ? undefined : "hidden"}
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

function SheetReviewCommentControls({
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
      if (!event.defaultPrevented && !isComposingKey(event) && event.key === "Escape")
        setPicking(false);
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

/**
 * Comment entry point in canvas chrome. Review pages keep the Sheet flow; the owner canvas
 * (`canvasCommentTool`) browses threads in the right Comments drawer and marks the canvas
 * with the bottom-bar Comment tool instead.
 */
export function ReviewCommentControls({
  projectId,
  review,
  editor,
  onLocate,
  canvasCommentTool = false,
}: {
  projectId: string;
  review: ProjectReview;
  editor: Editor | null;
  onLocate?: () => void;
  canvasCommentTool?: boolean;
}) {
  if (!canvasCommentTool) {
    return (
      <SheetReviewCommentControls
        projectId={projectId}
        review={review}
        editor={editor}
        onLocate={onLocate}
      />
    );
  }
  return <CanvasReviewCommentControls projectId={projectId} review={review} editor={editor} />;
}

function CanvasReviewCommentControls({
  projectId,
  review,
  editor,
}: {
  projectId: string;
  review: ProjectReview;
  editor: Editor | null;
}) {
  const { t } = useTranslation("review");
  const commentsOpen = useCanvasRailStore((state) => state.rightDrawer === "comments");
  useEffect(() => {
    useCanvasReviewStore.getState().publish(projectId, review, editor);
  });
  useEffect(() => () => useCanvasReviewStore.getState().clear(projectId), [projectId]);
  const count = review.data?.threads.filter((thread) => !thread.resolved).length ?? 0;
  const openThread = (thread: ReviewThread) => {
    if (editor) focusReviewAnchor(editor, thread.anchor);
    useCanvasReviewStore.getState().selectThread(thread.id);
    useCanvasRailStore.getState().setRightDrawer("comments");
  };
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="h-10 rounded-full bg-popover/75 px-3 backdrop-blur-md"
        title={t("comments")}
        aria-label={t("commentsCount", { count })}
        aria-pressed={commentsOpen}
        onClick={() => useCanvasRailStore.getState().toggleRightDrawer("comments")}
      >
        <ChatCircleIcon />
        {count > 0 && count}
      </Button>
      <ReviewAnchors
        editor={review.connection === "ended" ? null : editor}
        threads={review.data?.threads ?? []}
        onSelect={openThread}
      />
      {editor ? <CanvasCommentTool key={projectId} review={review} editor={editor} /> : null}
    </>
  );
}

type CanvasMark =
  | { kind: "pin"; screen: { x: number; y: number } }
  | {
      kind: "box" | "lasso";
      screen: Array<{ x: number; y: number }>;
    };

const MIN_REGION_PX = 6;

/**
 * Comment marking on the owner canvas. Pin drops a comment where you click; Box and Lasso
 * mark an area by dragging. Either way a small composer opens at the mark and posts the
 * thread straight away, so the Comments drawer picks it up from the shared review data.
 */
function CanvasCommentTool({ review, editor }: { review: ProjectReview; editor: Editor }) {
  const { t } = useTranslation("canvas");
  const active = useCanvasRailStore((state) => state.commentToolActive);
  const mode = useCanvasRailStore((state) => state.commentMarkMode);
  const [mark, setMark] = useState<CanvasMark | null>(null);
  const [composer, setComposer] = useState<ReviewAnchor | null>(null);
  const [frame, setFrame] = useState<DOMRect | null>(null);
  const startDrag = usePointerDrag(active && review.connection === "connected" ? mode : "inactive");

  useEffect(() => {
    if (!active) {
      setMark(null);
      setComposer(null);
      return;
    }
    const measure = () => setFrame(editor.getContainer().getBoundingClientRect());
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [active, editor]);

  const connected = review.connection === "connected";
  const retainingDraft = review.connection === "disconnected" && composer !== null;
  if (!active || !frame || (!connected && !retainingDraft)) return null;

  const toPage = (point: { x: number; y: number }) => editor.screenToPage(point);

  const finish = (current: CanvasMark) => {
    setMark(null);
    if (current.kind === "pin") {
      setComposer(createReviewAnchor(editor, toPage(current.screen)));
      return;
    }
    const xs = current.screen.map((point) => point.x);
    const ys = current.screen.map((point) => point.y);
    const width = Math.max(...xs) - Math.min(...xs);
    const height = Math.max(...ys) - Math.min(...ys);
    const center = { x: Math.min(...xs) + width / 2, y: Math.min(...ys) + height / 2 };
    const anchor =
      width < MIN_REGION_PX && height < MIN_REGION_PX
        ? createReviewAnchor(editor, toPage(center))
        : createReviewAnchorForRegion(editor, current.screen.map(toPage));
    setComposer(anchor);
  };

  const boxPoints = (points: Array<{ x: number; y: number }>) => {
    const [start, end] = [points[0], points[points.length - 1]];
    return [start, { x: end.x, y: start.y }, end, { x: start.x, y: end.y }];
  };

  // Portal to <body>: the Comments button lives in the z-300 top bar, which would lift this
  // z-150 surface above the bottom creation bar and hide the Pin/Lasso/Box switcher.
  return createPortal(
    <>
      <div
        data-canvas-comment-surface
        className="fixed z-150 cursor-crosshair touch-none"
        style={{ left: frame.left, top: frame.top, width: frame.width, height: frame.height }}
        onPointerDown={(event) => {
          if (!connected || event.button !== 0 || event.isPrimary === false) return;
          event.preventDefault();
          event.stopPropagation();
          setComposer(null);
          const point = { x: event.clientX, y: event.clientY };
          if (mode === "pin") {
            finish({ kind: "pin", screen: point });
            return;
          }
          let screen = [point];
          setMark({ kind: mode, screen });
          startDrag(event, {
            move: (moveEvent) => {
              const next = { x: moveEvent.clientX, y: moveEvent.clientY };
              screen = mode === "box" ? [point, next] : [...screen, next];
              setMark({ kind: mode, screen });
            },
            cancel: () => setMark(null),
            finish: () => finish({ kind: mode, screen }),
          });
        }}
        onWheel={(event) => {
          // Keep panning and zooming the canvas while marking.
          const { x, y, z } = editor.getCamera();
          if (event.ctrlKey || event.metaKey) {
            const next = Math.max(0.1, Math.min(8, z * (event.deltaY < 0 ? 1.08 : 1 / 1.08)));
            const page = editor.screenToPage({ x: event.clientX, y: event.clientY });
            editor.setCamera({
              x: (event.clientX - frame.left) / next - page.x,
              y: (event.clientY - frame.top) / next - page.y,
              z: next,
            });
          } else {
            editor.setCamera({ x: x - event.deltaX / z, y: y - event.deltaY / z, z });
          }
        }}
      >
        {mark && mark.kind !== "pin" && mark.screen.length > 1 ? (
          <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full">
            <polygon
              points={(mark.kind === "box" ? boxPoints(mark.screen) : mark.screen)
                .map((point) => `${point.x - frame.left},${point.y - frame.top}`)
                .join(" ")}
              className="fill-primary/10 stroke-primary"
              strokeWidth={1.5}
              strokeDasharray={mark.kind === "lasso" ? "4 3" : undefined}
            />
          </svg>
        ) : null}
        <p className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 rounded-full border border-border/80 bg-popover/90 px-3 py-1.5 text-[12px] text-foreground shadow-lg backdrop-blur-xl">
          {mode === "pin"
            ? t("workspaceDrawers.commentModes.pinHint")
            : t("workspaceDrawers.commentModes.areaHint")}
        </p>
      </div>
      {composer ? (
        <InlineCommentComposer
          key={`${composer.pageId}:${composer.x}:${composer.y}`}
          review={review}
          anchor={composer}
          editor={editor}
          onClose={() => setComposer(null)}
        />
      ) : null}
    </>,
    document.body,
  );
}

function InlineCommentComposer({
  review,
  anchor,
  editor,
  onClose,
}: {
  review: ProjectReview;
  anchor: ReviewAnchor;
  editor: Editor;
  onClose: () => void;
}) {
  const { t } = useTranslation("canvas");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const canSend = Boolean(review.data?.viewer.canComment) && review.connection === "connected";
  // Keep the draft attached to its page/shape as the camera moves, just like posted comments.
  const [, update] = useState(0);
  useEffect(() => editor.store.listen(() => update((value) => value + 1)), [editor]);
  const point = resolveReviewAnchor(editor, anchor);
  if (point.pageId !== editor.getCurrentPageId()) return null;
  const screen = editor.pageToScreen(point);
  const width = 272;
  const left = Math.max(8, Math.min(screen.x + 14, window.innerWidth - width - 8));
  const top = Math.max(8, Math.min(screen.y - 18, window.innerHeight - 180));

  const send = async () => {
    if (!canSend || busy || !body.trim()) return;
    setBusy(true);
    setFailed(false);
    try {
      await review.addComment({ body: body.trim(), clientMutationId: crypto.randomUUID(), anchor });
      onClose();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <span
        aria-hidden="true"
        className="pointer-events-none fixed z-151 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-primary shadow"
        style={{ left: screen.x, top: screen.y }}
      />
      <form
        aria-label={t("workspaceDrawers.comments.composerLabel")}
        className="fixed z-151 space-y-2 rounded-[14px] border border-border/80 bg-popover/95 p-2.5 shadow-2xl backdrop-blur-xl"
        style={{ left, top, width }}
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <Textarea
          autoFocus
          aria-label={t("workspaceDrawers.comments.composerLabel")}
          maxLength={5000}
          value={body}
          readOnly={busy}
          placeholder={t("workspaceDrawers.comments.composerPlaceholder")}
          className="min-h-16 resize-none text-[13px]"
          onChange={(event) => setBody(event.target.value)}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (isComposingKey(event.nativeEvent)) return;
            if (event.key === "Escape") onClose();
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) void send();
          }}
        />
        {review.connection === "disconnected" ? (
          <p role="status" className="text-xs text-muted-foreground">
            {t("review:disconnected")}
          </p>
        ) : failed ? (
          <p role="alert" className="text-[11px] text-destructive">
            {t("workspaceDrawers.comments.sendFailed")}
          </p>
        ) : null}
        <div className="flex justify-end gap-1.5">
          <Button type="button" size="sm" variant="ghost" onClick={onClose}>
            {t("workspaceDrawers.comments.cancel")}
          </Button>
          <Button type="submit" size="sm" disabled={!canSend || busy || !body.trim()}>
            {t("workspaceDrawers.comments.send")}
          </Button>
        </div>
      </form>
    </>
  );
}

/** Thread browser for the right Comments drawer; reads the owner canvas review connection. */
export function ReviewCommentsDrawerPanel({
  projectId,
  onClose,
}: {
  projectId: string;
  onClose: () => void;
}) {
  const { t } = useTranslation("review");
  const { t: tc } = useTranslation("canvas");
  const review = useCanvasReviewStore((state) =>
    state.projectId === projectId ? state.review : null,
  );
  const editor = useCanvasReviewStore((state) => state.editor);
  const selectedThread = useCanvasReviewStore((state) => state.selectedThread);
  const selectThread = useCanvasReviewStore((state) => state.selectThread);
  const commentToolActive = useCanvasRailStore((state) => state.commentToolActive);
  const [tab, setTab] = useState("open");
  const threads = (review?.data?.threads ?? []).filter(
    (thread) => thread.resolved === (tab === "resolved"),
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-border/60 pr-2 pl-4">
        <h2 className="text-[13px] font-semibold text-foreground">
          {tc("workspaceDrawers.comments.title")}
        </h2>
        <button
          type="button"
          aria-label={tc("workspaceDrawers.comments.close")}
          title={tc("workspaceDrawers.comments.close")}
          onClick={onClose}
          className="flex h-8 w-8 items-center justify-center rounded-[8px] text-muted-foreground transition-colors hover:bg-accent/70 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
        >
          <XIcon className="h-3.5 w-3.5" weight="bold" />
        </button>
      </div>
      {!review ? (
        <p className="px-4 py-6 text-[12px] text-muted-foreground">
          {tc("workspaceDrawers.comments.unavailable")}
        </p>
      ) : review.connection === "ended" ? (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          <RetainedDrafts projectId={projectId} />
        </div>
      ) : (
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-3">
          {review.connection === "disconnected" && (
            <p role="status" className="text-xs text-muted-foreground">
              {t("disconnected")}
            </p>
          )}
          <div className="flex items-center justify-between gap-2">
            <Tabs value={tab} onValueChange={setTab}>
              <TabsList>
                <TabsTrigger value="open">{t("unresolved")}</TabsTrigger>
                <TabsTrigger value="resolved">{t("resolved")}</TabsTrigger>
              </TabsList>
            </Tabs>
            <Button
              variant={commentToolActive ? "secondary" : "outline"}
              size="sm"
              disabled={!editor || review.connection !== "connected"}
              aria-pressed={commentToolActive}
              onClick={() => {
                if (editor) toggleCanvasCommentTool(editor);
              }}
            >
              <ChatCircleIcon />
              {t("newComment")}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">{t("commentVisibility")}</p>
          {threads.length === 0 && (
            <p className="text-sm text-muted-foreground">{t("noComments")}</p>
          )}
          {threads.map((thread) => (
            <ThreadItem
              key={thread.id}
              thread={thread}
              review={review}
              projectId={projectId}
              objectDeleted={Boolean(editor && resolveReviewAnchor(editor, thread.anchor).deleted)}
              selected={thread.id === selectedThread}
              onSelect={() => selectThread(thread.id)}
              onLocate={() => {
                if (editor) focusReviewAnchor(editor, thread.anchor);
                selectThread(thread.id);
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
