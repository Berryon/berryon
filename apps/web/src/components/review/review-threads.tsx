import { ChatCircleIcon, MapPinIcon, XIcon } from "@phosphor-icons/react";
import type { ReviewAnchor, ReviewComment, ReviewThread } from "@repo/shared";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import type { ProjectReview } from "@/hooks/use-project-review";
import { useSession } from "@/lib/auth-client";
import {
  clearReviewDraft,
  type ReviewDraft,
  readRetainedReviewDrafts,
  readReviewDraft,
  writeReviewDraft,
} from "@/lib/review-drafts";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";

export function useReviewDraft(key: string, initialBody = "", anonymousKey?: string) {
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
export function CommentComposer({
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
  const [draft, setDraft, clearDraft] = useReviewDraft(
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
      <p className="text-xs font-medium">{comment.author.name || t("guest")}</p>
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
export function ThreadItem({
  thread,
  review,
  projectId,
  selected,
  onSelect,
  onLocate,
  objectDeleted,
  removedLabel,
  actions,
}: {
  thread: ReviewThread;
  review: ProjectReview;
  projectId: string;
  selected: boolean;
  onSelect: () => void;
  onLocate?: () => void;
  objectDeleted: boolean;
  removedLabel?: string;
  actions?: ReactNode;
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
    <article
      data-review-thread={thread.id}
      tabIndex={-1}
      className="border-b border-border py-3 outline-hidden"
    >
      {objectDeleted && (
        <p className="text-xs text-muted-foreground">{removedLabel ?? t("objectDeleted")}</p>
      )}
      <div className="flex items-center justify-between gap-2">
        {onLocate ? (
          <Button size="sm" variant="ghost" onClick={onLocate}>
            <MapPinIcon />
            {t("locate")}
          </Button>
        ) : (
          <span />
        )}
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
        <div className="flex flex-wrap items-center">
          <Button size="sm" variant="ghost" onClick={onSelect}>
            {t("reply")}
          </Button>
          {actions}
        </div>
      )}
      {selected && actions}
    </article>
  );
}
export function RetainedDrafts({ projectId }: { projectId: string }) {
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

export type ReviewTab = "open" | "resolved";

export function ReviewCommentsPanel({
  projectId,
  review,
  onClose,
  tab,
  onTabChange,
  picking,
  onPick,
  onSignIn,
  isRemoved,
  selectedThread,
  onSelectThread,
  onLocate,
  nodeCanvas = false,
  threadActions,
}: {
  projectId: string;
  review: ProjectReview | null;
  onClose: () => void;
  tab: ReviewTab;
  onTabChange: (tab: ReviewTab) => void;
  picking: boolean;
  onPick?: () => void;
  onSignIn?: () => void;
  isRemoved: (thread: ReviewThread) => boolean;
  selectedThread: string | undefined;
  onSelectThread: (id: string) => void;
  onLocate: (thread: ReviewThread) => void;
  nodeCanvas?: boolean;
  threadActions?: (thread: ReviewThread) => ReactNode;
}) {
  const { t } = useTranslation("review");
  const { t: tc } = useTranslation("canvas");
  const threads = (review?.data?.threads ?? []).filter(
    (thread) => thread.resolved === (tab === "resolved"),
  );
  const signIn = review?.data && !review.data.viewer.canComment ? onSignIn : undefined;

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
          <div className={cn("flex items-center justify-between gap-2", nodeCanvas && "flex-wrap")}>
            <Tabs value={tab} onValueChange={(value) => onTabChange(value as ReviewTab)}>
              <TabsList>
                <TabsTrigger value="open">{t("unresolved")}</TabsTrigger>
                <TabsTrigger value="resolved">{t("resolved")}</TabsTrigger>
              </TabsList>
            </Tabs>
            {signIn ? (
              <Button variant="outline" size="sm" onClick={signIn}>
                {t("loginToComment")}
              </Button>
            ) : (
              <Button
                variant={picking ? "secondary" : "outline"}
                size="sm"
                disabled={!onPick || review.connection !== "connected"}
                aria-pressed={picking}
                onClick={onPick}
              >
                <ChatCircleIcon />
                {t("newComment")}
              </Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">{t("commentVisibility")}</p>
          {threads.length === 0 && (
            <p className="text-sm text-muted-foreground">{t("noComments")}</p>
          )}
          {threads.map((thread) => {
            const removed = isRemoved(thread);
            return (
              <ThreadItem
                key={thread.id}
                thread={thread}
                review={review}
                projectId={projectId}
                objectDeleted={removed}
                removedLabel={nodeCanvas ? t("nodeRemoved") : undefined}
                selected={thread.id === selectedThread}
                onSelect={() => onSelectThread(thread.id)}
                onLocate={removed && nodeCanvas ? undefined : () => onLocate(thread)}
                actions={threadActions?.(thread)}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
