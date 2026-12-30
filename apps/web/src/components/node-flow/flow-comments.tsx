import type { ReviewAnchor, ReviewThread } from "@repo/shared";
import { useReactFlow, useStore } from "@xyflow/react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { shallow } from "zustand/shallow";
import {
  InlineCommentForm,
  ReviewCommentsButton,
  ReviewPin,
} from "@/components/review/review-comment-parts";
import { ReviewCommentsPanel, useReviewDraft } from "@/components/review/review-threads";
import { OverlayLayer } from "@/components/ui/overlay-layer";
import { ApiError } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { detachFlowAnchor, resolveFlowAnchor } from "@/lib/flow-comment-anchors";
import { isComposingKey } from "@/lib/ime-keyboard";
import { hasOpenRadixOverlay } from "@/lib/overlay-keyboard";
import { type FlowComments, toFlowNodeRect } from "./use-flow-comments";

const PIN_RADIUS = 14;
const CLICK_SLOP = 5;

export function FlowCommentsButton({ comments }: { comments: FlowComments }) {
  return (
    <ReviewCommentsButton
      count={comments.count}
      pressed={comments.open}
      onClick={comments.toggle}
    />
  );
}

export function FlowCommentsDrawer({
  comments,
  onSignIn,
  threadActions,
}: {
  comments: FlowComments;
  onSignIn?: () => void;
  threadActions?: (thread: ReviewThread) => ReactNode;
}) {
  const { t } = useTranslation("review");
  if (!comments.open) return null;
  const close = () => {
    comments.close();
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>("[data-review-comments-toggle]")?.focus(),
    );
  };
  return (
    <OverlayLayer.Provider value={250}>
      <aside
        aria-label={t("comments")}
        data-canvas-right-drawer="comments"
        data-canvas-shortcuts="off"
        className="pointer-events-auto fixed top-0 bottom-0 z-250 flex w-[280px] flex-col border-l border-border bg-popover/95 shadow-[-12px_0_32px_rgba(0,0,0,0.18)] backdrop-blur-xl max-sm:w-full"
        style={{ right: "var(--agent-right-dock-inset, 0px)" }}
        onWheel={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (
            event.key === "Escape" &&
            !event.defaultPrevented &&
            !isComposingKey(event.nativeEvent)
          ) {
            event.preventDefault();
            close();
          }
        }}
      >
        <ReviewCommentsPanel
          projectId={comments.projectId}
          review={comments.review}
          onClose={close}
          tab={comments.tab}
          onTabChange={comments.setTab}
          picking={comments.picking}
          onPick={comments.togglePicking}
          onSignIn={onSignIn}
          isRemoved={(thread) => comments.isRemoved(thread.anchor)}
          nodeCanvas
          selectedThread={comments.selectedThread}
          onSelectThread={comments.selectThread}
          onLocate={comments.locate}
          threadActions={threadActions}
        />
      </aside>
    </OverlayLayer.Provider>
  );
}

export function FlowCommentsLayer({ comments }: { comments: FlowComments }) {
  const pane = useStore((state) => state.domNode);
  const host = pane?.querySelector(".react-flow__renderer");
  const { anchor, picking } = comments;
  return (
    <>
      {host &&
        createPortal(
          <>
            {picking && <PickSurface comments={comments} />}
            <Pins comments={comments} />
          </>,
          host,
        )}
      {anchor && <CommentForm comments={comments} anchor={anchor} />}
    </>
  );
}

function Pins({ comments }: { comments: FlowComments }) {
  const { t } = useTranslation("review");
  const { openThreads, isRemoved, openThread, review } = comments;
  const points = useStore(
    ({ nodeLookup, transform: [panX, panY, zoom] }) =>
      openThreads.flatMap(({ anchor }) => {
        const node = anchor.shapeId ? nodeLookup.get(anchor.shapeId) : undefined;
        const rect = toFlowNodeRect(node);
        if (isRemoved(anchor) || (anchor.shapeId && !rect)) return [null, null];
        const { x, y } = resolveFlowAnchor(anchor, rect);
        return [x * zoom + panX, y * zoom + panY];
      }),
    shallow,
  );
  if (review.connection === "ended" || openThreads.length === 0) return null;
  return (
    <div className="nopan pointer-events-none absolute inset-0 z-40 overflow-hidden">
      {openThreads.map((thread, index) => {
        const left = points[index * 2];
        const top = points[index * 2 + 1];
        if (left == null || top == null) return null;
        return (
          <ReviewPin
            key={thread.id}
            number={index + 1}
            title={t("locate")}
            style={{ left: left - PIN_RADIUS, top: top - PIN_RADIUS }}
            onClick={() => openThread(thread)}
          />
        );
      })}
    </div>
  );
}

function PickSurface({ comments }: { comments: FlowComments }) {
  const { t } = useTranslation(["review", "canvas"]);
  const surface = useRef<HTMLButtonElement>(null);
  const pressed = useRef<{ x: number; y: number } | null>(null);
  const { anchor, stop, pickAt } = comments;
  useEffect(() => {
    if (!anchor) surface.current?.focus({ preventScroll: true });
  }, [anchor]);
  useEffect(() => {
    const leave = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || isComposingKey(event)) return;
      if (!hasOpenRadixOverlay()) stop();
    };
    window.addEventListener("keydown", leave);
    return () => window.removeEventListener("keydown", leave);
  }, [stop]);
  return (
    <>
      <button
        ref={surface}
        type="button"
        data-canvas-comment-surface
        aria-label={t("pickLocationKeyboard")}
        className="absolute inset-0 z-30 cursor-crosshair outline-hidden"
        onKeyDown={(event) => event.key === " " && event.preventDefault()}
        onKeyUp={(event) => event.key === " " && event.preventDefault()}
        onPointerDown={(event) => {
          pressed.current = { x: event.clientX, y: event.clientY };
        }}
        onClick={(event) => {
          if (event.detail === 0) {
            pickAt();
            return;
          }
          const from = pressed.current;
          const moved = from ? Math.hypot(event.clientX - from.x, event.clientY - from.y) : 0;
          if (moved <= CLICK_SLOP) pickAt({ x: event.clientX, y: event.clientY });
        }}
      />
      <p className="pointer-events-none absolute top-20 left-1/2 z-40 w-max max-w-[calc(100%-24px)] -translate-x-1/2 rounded-full border border-border/80 bg-popover/90 px-3 py-1.5 text-center text-[12px] text-foreground shadow-lg backdrop-blur-xl">
        {t("canvas:workspaceDrawers.commentModes.pinHint")}
      </p>
    </>
  );
}

function CommentForm({ comments, anchor }: { comments: FlowComments; anchor: ReviewAnchor }) {
  const { t } = useTranslation(["review", "canvas"]);
  const { data: session } = useSession();
  const graph = useReactFlow();
  const { review, picking, closeForm, isRemoved } = comments;
  const [draft, setDraft] = useReviewDraft(
    `review-draft:${comments.projectId}:${session?.user.id ?? "anonymous"}:canvas`,
  );
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<"nodeRemoved" | "sendFailed">();
  const target = (draft.locked && draft.anchor) || anchor;
  const attached = isRemoved(target) ? detachFlowAnchor(target) : target;
  const [x, y] = useStore(({ nodeLookup, transform: [panX, panY, zoom] }) => {
    const node = attached.shapeId ? nodeLookup.get(attached.shapeId) : undefined;
    const point = resolveFlowAnchor(attached, toFlowNodeRect(node));
    return [point.x, point.y, panX, panY, zoom];
  }, shallow);
  const canSend = comments.canComment && review.connection === "connected";

  useEffect(() => {
    if (picking) return;
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Element && !event.target.closest("[data-comment-form]"))
        closeForm();
    };
    window.addEventListener("pointerdown", closeOutside, true);
    return () => window.removeEventListener("pointerdown", closeOutside, true);
  }, [closeForm, picking]);

  const send = async () => {
    if (!canSend || busy || !draft.body.trim()) return;
    const submitted = { ...draft, anchor: attached, locked: true };
    setDraft(submitted);
    setBusy(true);
    setFailure(undefined);
    try {
      await review.addComment({
        body: draft.body.trim(),
        clientMutationId: draft.clientMutationId,
        anchor: attached,
      });
      setDraft({ body: "", clientMutationId: crypto.randomUUID() });
      closeForm();
    } catch (error) {
      const status = error instanceof ApiError ? error.status : undefined;
      if (status !== undefined && status < 500)
        setDraft({ body: draft.body, clientMutationId: crypto.randomUUID() });
      setFailure(status === 409 ? "nodeRemoved" : "sendFailed");
    } finally {
      setBusy(false);
    }
  };

  let notice: { text: string; tone: "status" | "error" } | undefined;
  if (review.connection === "disconnected") notice = { text: t("disconnected"), tone: "status" };
  else if (failure === "nodeRemoved") notice = { text: t("nodeRemoved"), tone: "error" };
  else if (failure)
    notice = { text: t("canvas:workspaceDrawers.comments.sendFailed"), tone: "error" };

  return createPortal(
    <div data-comment-form data-canvas-shortcuts="off">
      <InlineCommentForm
        screen={graph.flowToScreenPosition({ x, y })}
        body={draft.body}
        onBodyChange={(body) => setDraft({ ...draft, body })}
        canSend={canSend}
        busy={busy}
        readOnly={busy || draft.locked}
        notice={notice}
        sendLabel={draft.locked && !busy ? t("retry") : undefined}
        onSend={() => void send()}
        onClose={closeForm}
      />
    </div>,
    document.body,
  );
}
