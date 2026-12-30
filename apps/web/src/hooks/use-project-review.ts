import {
  type ReviewAccess,
  type ReviewAnchor,
  type ReviewCamera,
  type ReviewSyncResponse,
  reviewAccessSchema,
} from "@repo/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, quietApi, unwrap } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { isProjectRealtimeConnected, subscribeProjectRealtime } from "@/lib/project-realtime";
import { isReviewAccessEnded, mergeReviewSync, reviewPollDelay } from "@/lib/review-sync-state";

export type ReviewConnection = "loading" | "connected" | "disconnected" | "ended";
export function useProjectReview(
  access: ReviewAccess & { includeDocument?: boolean },
  getCamera?: () => ReviewCamera | undefined,
  nodeCanvas = false,
) {
  const { data: session, isPending } = useSession();
  const [data, setData] = useState<ReviewSyncResponse | null>(null);
  const [connectionId, setConnectionId] = useState("");
  const [connection, setConnection] = useState<ReviewConnection>("loading");
  const cameraRef = useRef(getCamera);
  cameraRef.current = getCamera;
  const stateRef = useRef<ReviewConnection>("loading");
  const epoch = useRef(0);
  const refreshRef = useRef<() => void>(() => {});
  const { projectId, token, includeDocument } = access;
  // This state is intentionally private to this mounted review surface, never the owner project cache.
  // biome-ignore lint/correctness/useExhaustiveDependencies: Session changes invalidate all cached review authorization.
  useEffect(() => {
    const generation = ++epoch.current;
    const connectionId = crypto.randomUUID();
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let running = false;
    let queued = false;
    let failures = 0;
    let revision: string | undefined;
    let ownerIdle = Boolean(cameraRef.current);
    const current = () => generation === epoch.current && !controller.signal.aborted;
    const ended = () => stateRef.current === "ended";
    const visibleDelay = () => {
      if (!nodeCanvas) return 1000;
      if (token) return 3000;
      return isProjectRealtimeConnected(projectId) ? 15000 : 4000;
    };
    const transition = (next: ReviewConnection) => {
      stateRef.current = next;
      setConnection(next);
    };
    setData(null);
    transition("loading");
    // Resolve the cookie before joining; otherwise one signed-in visitor briefly joins as a guest.
    if (isPending) return;
    setConnectionId(connectionId);
    if (!reviewAccessSchema.safeParse({ projectId, token }).success) {
      transition("ended");
      return () => {
        ++epoch.current;
        controller.abort();
      };
    }
    const poll = async () => {
      if (!current() || ended()) return;
      if (running) {
        queued = true;
        return;
      }
      clearTimeout(timer);
      running = true;
      try {
        const result = await unwrap(
          quietApi.api["project-review"].sync.$post(
            {
              json: {
                projectId,
                token,
                connectionId,
                includeDocument,
                knownRevision: revision,
                camera: cameraRef.current?.(),
              },
            },
            { init: { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]) } },
          ),
        );
        if (!current() || ended()) return;
        revision = result.revision;
        ownerIdle =
          Boolean(cameraRef.current) && !result.presence.some((person) => !person.isOwner);
        setData((previous) => mergeReviewSync(previous, result));
        failures = 0;
        transition(navigator.onLine ? "connected" : "disconnected");
      } catch (error) {
        if (!current() || ended()) return;
        if (error instanceof ApiError && isReviewAccessEnded(error.status)) {
          setData(null);
          transition("ended");
        } else {
          failures += 1;
          transition("disconnected");
        }
      } finally {
        running = false;
        if (current() && !ended()) {
          const delay = queued
            ? 0
            : reviewPollDelay(document.hidden || ownerIdle, failures, visibleDelay());
          queued = false;
          timer = setTimeout(poll, delay);
        }
      }
    };
    refreshRef.current = () => {
      void poll();
    };
    // Publish a cleared camera on blur/hide as well as restoring it on focus.
    const wake = () => void poll();
    const offline = () => {
      if (current() && !ended()) transition("disconnected");
    };
    window.addEventListener("offline", offline);
    window.addEventListener("online", wake);
    window.addEventListener("focus", wake);
    window.addEventListener("blur", wake);
    document.addEventListener("visibilitychange", wake);
    const unsubscribe =
      nodeCanvas && !token
        ? subscribeProjectRealtime(projectId, (event) => {
            if (event.kind === "project_review" && event.revision === undefined) void poll();
          })
        : undefined;
    void poll();
    return () => {
      ++epoch.current;
      controller.abort();
      clearTimeout(timer);
      unsubscribe?.();
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", wake);
      window.removeEventListener("focus", wake);
      window.removeEventListener("blur", wake);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [projectId, token, includeDocument, nodeCanvas, session?.user.id, isPending]);

  const mutate = useCallback(async (request: () => Promise<unknown>) => {
    if (stateRef.current !== "connected") throw new Error("Review unavailable");
    const generation = epoch.current;
    try {
      await request();
      if (generation === epoch.current) refreshRef.current();
    } catch (error) {
      if (
        generation === epoch.current &&
        error instanceof ApiError &&
        isReviewAccessEnded(error.status)
      ) {
        stateRef.current = "ended";
        setConnection("ended");
        setData(null);
      }
      throw error;
    }
  }, []);
  return {
    data,
    connection,
    connectionId,
    addComment: (input: {
      body: string;
      clientMutationId: string;
      threadId?: string;
      anchor?: ReviewAnchor;
    }) =>
      mutate(() =>
        unwrap(
          quietApi.api["project-review"]["comment-add"].$post(
            {
              json: { projectId, token, ...input },
            },
            { init: { signal: AbortSignal.timeout(15000) } },
          ),
        ),
      ),
    editComment: (commentId: string, body: string) =>
      mutate(() =>
        unwrap(
          quietApi.api["project-review"]["comment-edit"].$post(
            {
              json: { projectId, token, commentId, body },
            },
            { init: { signal: AbortSignal.timeout(15000) } },
          ),
        ),
      ),
    deleteComment: (commentId: string) =>
      mutate(() =>
        unwrap(
          quietApi.api["project-review"]["comment-delete"].$post(
            {
              json: { projectId, token, commentId },
            },
            { init: { signal: AbortSignal.timeout(15000) } },
          ),
        ),
      ),
    resolveThread: (threadId: string, resolved: boolean) =>
      mutate(() =>
        unwrap(
          quietApi.api["project-review"]["thread-resolve"].$post(
            {
              json: { projectId, token, threadId, resolved },
            },
            { init: { signal: AbortSignal.timeout(15000) } },
          ),
        ),
      ),
  };
}
export type ProjectReview = ReturnType<typeof useProjectReview>;
