import type { ReviewCamera, ReviewPresence, ReviewThread } from "@repo/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import type { Editor, TLPageId } from "tldraw";
import { Button } from "@/components/ui/button";
import { resolveReviewAnchor } from "@/lib/review-anchors";
import { isReviewPointInViewport, projectReviewCursor } from "@/lib/review-cursor";
import { fitReviewCamera } from "@/lib/review-geometry";
import {
  getReviewGuestNumber,
  getReviewPeople,
  isSelfReviewPresence,
  reviewPresenceColor,
  reviewPresenceKey,
} from "@/lib/review-presence-people";
import { selectReviewPresenter } from "@/lib/review-sync-state";

export { ReviewPresenceAvatars } from "./review-presence-avatars";

export function useReviewCamera(editor: Editor | null) {
  const pointer = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    pointer.current = null;
    if (!editor) return;
    const container = editor.getContainer();
    const clear = () => {
      pointer.current = null;
    };
    const move = (event: PointerEvent) => {
      const target = event.target;
      if (
        event.pointerType === "touch" ||
        !(target instanceof Element) ||
        !container.contains(target) ||
        !target.closest(".tl-canvas")
      ) {
        clear();
        return;
      }
      pointer.current = { x: event.clientX, y: event.clientY };
    };
    const visibility = () => {
      if (document.hidden) clear();
    };
    document.addEventListener("pointermove", move, true);
    container.addEventListener("pointerleave", clear);
    window.addEventListener("blur", clear);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      clear();
      document.removeEventListener("pointermove", move, true);
      container.removeEventListener("pointerleave", clear);
      window.removeEventListener("blur", clear);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [editor]);
  return useCallback((): ReviewCamera | undefined => {
    if (!editor || document.hidden || !document.hasFocus()) return;
    const camera = editor.getCamera();
    const bounds = editor.getViewportScreenBounds();
    if (bounds.w <= 0 || bounds.h <= 0) return;
    const point = pointer.current;
    const cursor =
      point && isReviewPointInViewport(point, bounds) ? editor.screenToPage(point) : null;
    return {
      x: camera.x,
      y: camera.y,
      z: camera.z,
      pageId: editor.getCurrentPageId(),
      screenWidth: bounds.w,
      screenHeight: bounds.h,
      ...(cursor ? { cursor: { x: cursor.x, y: cursor.y } } : {}),
    };
  }, [editor]);
}
export function useReviewFollow(
  editor: Editor | null,
  presence: ReviewPresence[],
  connected: boolean,
) {
  const [following, setFollowing] = useState(false);
  const [ownerLeft, setOwnerLeft] = useState(false);
  const presenter = useRef<string | undefined>(undefined);
  const owner = connected ? selectReviewPresenter(presence, presenter.current) : undefined;
  presenter.current = owner?.connectionId;
  useEffect(() => {
    if (following && !owner) {
      setFollowing(false);
      setOwnerLeft(true);
    }
  }, [following, owner]);
  useEffect(() => {
    if (!editor || !following || !owner?.camera) return;
    const camera = owner.camera;
    if (!editor.getPages().some((page) => page.id === camera.pageId)) return;
    editor.setCurrentPage(camera.pageId as TLPageId);
    const bounds = editor.getViewportScreenBounds();
    if (bounds.w <= 0 || bounds.h <= 0) return;
    const duration = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 250;
    editor.setCamera(fitReviewCamera(camera, bounds.w, bounds.h), { animation: { duration } });
    return () => {
      editor.stopCameraAnimation();
    };
  }, [editor, following, owner]);
  useEffect(() => {
    if (!editor || !following) return;
    const stop = () => {
      editor.stopCameraAnimation();
      setFollowing(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") stop();
    };
    const container = editor.getContainer();
    container.addEventListener("pointerdown", stop, true);
    container.addEventListener("wheel", stop, true);
    window.addEventListener("keydown", key);
    return () => {
      container.removeEventListener("pointerdown", stop, true);
      container.removeEventListener("wheel", stop, true);
      window.removeEventListener("keydown", key);
    };
  }, [editor, following]);
  return {
    following,
    ownerLeft,
    owner,
    stop: () => {
      editor?.stopCameraAnimation();
      setFollowing(false);
    },
    toggle: () => {
      editor?.stopCameraAnimation();
      setOwnerLeft(false);
      setFollowing((value) => !value);
    },
  };
}
export function ReviewPresenceCursors({
  editor,
  presence,
  viewerId,
  connectionId,
}: {
  editor: Editor | null;
  presence: ReviewPresence[];
  viewerId: string | null;
  connectionId?: string;
}) {
  const { t } = useTranslation("review");
  const [, update] = useState(0);
  const people = getReviewPeople(presence);
  const hasRemotePeople = people.some(
    (person) => !isSelfReviewPresence(person, viewerId, connectionId),
  );
  useEffect(() => {
    if (!editor || !hasRemotePeople) return;
    let rafId: number | null = null;
    const refresh = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        update((value) => value + 1);
      });
    };
    const unlisten = editor.store.listen(refresh);
    const observer = new ResizeObserver(refresh);
    observer.observe(editor.getContainer());
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      unlisten();
      observer.disconnect();
    };
  }, [editor, hasRemotePeople]);
  if (!editor || !hasRemotePeople) return null;
  const viewport = editor.getViewportScreenBounds();
  const guestCount = people.filter((person) => !person.user).length;
  return createPortal(
    <div
      className="pointer-events-none fixed z-100 overflow-hidden"
      style={{ left: viewport.x, top: viewport.y, width: viewport.w, height: viewport.h }}
    >
      {people.map((person) => {
        if (isSelfReviewPresence(person, viewerId, connectionId)) return null;
        const point = projectReviewCursor(
          person.camera,
          editor.getCurrentPageId(),
          viewport,
          (cursor) => editor.pageToScreen(cursor),
        );
        if (!point) return null;
        let name = person.user?.name || t("guest");
        if (!person.user && guestCount > 1) {
          name = t("numberedGuest", { number: getReviewGuestNumber(person, people) });
        }
        const color = reviewPresenceColor(person);
        return (
          <div
            key={reviewPresenceKey(person)}
            role="img"
            aria-label={name}
            className="absolute"
            style={{ left: point.x, top: point.y }}
          >
            <svg width="18" height="23" viewBox="0 0 18 23" aria-hidden="true">
              <path
                d="M1 1L1 18L5.5 14L9 22L12 20.5L8.5 13L16 13Z"
                fill={color}
                stroke="var(--background)"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
            </svg>
            <span
              className="absolute left-3 top-4 max-w-40 truncate rounded px-2 py-0.5 text-xs text-black shadow-sm"
              style={{ backgroundColor: color }}
              title={name}
            >
              {name}
            </span>
          </div>
        );
      })}
    </div>,
    document.body,
  );
}
export function ReviewAnchors({
  editor,
  threads,
  onSelect,
}: {
  editor: Editor | null;
  threads: ReviewThread[];
  onSelect: (thread: ReviewThread) => void;
}) {
  const { t } = useTranslation("review");
  const [, update] = useState(0);
  const unresolvedThreads = threads.filter((thread) => !thread.resolved);
  const hasUnresolvedThreads = unresolvedThreads.length > 0;
  useEffect(() => {
    if (!editor || !hasUnresolvedThreads) return;
    let rafId: number | null = null;
    const refresh = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        update((value) => value + 1);
      });
    };
    const unlisten = editor.store.listen(refresh);
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      unlisten();
    };
  }, [editor, hasUnresolvedThreads]);
  if (!editor || !hasUnresolvedThreads) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-200">
      {unresolvedThreads.map((thread, index) => {
        const anchor = resolveReviewAnchor(editor, thread.anchor);
        if (anchor.pageId !== editor.getCurrentPageId()) return null;
        const point = editor.pageToScreen(anchor);
        return (
          <Button
            key={thread.id}
            size="icon"
            variant="secondary"
            className="pointer-events-auto absolute size-7 rounded-full border border-border shadow-sm"
            style={{ left: point.x - 14, top: point.y - 14 }}
            title={t(anchor.deleted ? "objectDeleted" : "locate")}
            aria-label={t("openThread", { count: index + 1 })}
            onClick={() => onSelect(thread)}
          >
            {index + 1}
          </Button>
        );
      })}
    </div>
  );
}

/** Remember only the visitor's viewport across login; this never saves project content. */
export function useReviewViewport(editor: Editor | null, projectId: string, revision?: string) {
  const restored = useRef(false);
  useEffect(() => {
    if (!editor || !revision || restored.current) return;
    restored.current = true;
    const key = `review-viewport:${projectId}`;
    try {
      const saved = JSON.parse(sessionStorage.getItem(key) ?? "null");
      if (
        saved &&
        [saved.x, saved.y, saved.z].every(
          (value) => typeof value === "number" && Number.isFinite(value),
        ) &&
        saved.z > 0 &&
        editor.getPages().some((page) => page.id === saved.pageId)
      ) {
        editor.setCurrentPage(saved.pageId as TLPageId);
        editor.setCamera(saved);
      }
    } catch {
      /* A missing/invalid viewport starts with the default view. */
    }
  }, [editor, projectId, revision]);
  useEffect(() => {
    if (!editor) return;
    const persist = () => {
      try {
        sessionStorage.setItem(
          `review-viewport:${projectId}`,
          JSON.stringify({ ...editor.getCamera(), pageId: editor.getCurrentPageId() }),
        );
      } catch {
        /* Storage is optional. */
      }
    };
    window.addEventListener("pagehide", persist);
    return () => {
      persist();
      window.removeEventListener("pagehide", persist);
    };
  }, [editor, projectId]);
}
