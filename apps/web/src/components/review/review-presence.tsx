import type { ReviewCamera, ReviewPresence, ReviewThread } from "@repo/shared";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Editor, TLPageId } from "tldraw";
import { Button } from "@/components/ui/button";
import { resolveReviewAnchor } from "@/lib/review-anchors";
import { fitReviewCamera } from "@/lib/review-geometry";
import { selectReviewPresenter } from "@/lib/review-sync-state";

export function getReviewCamera(editor: Editor | null): ReviewCamera | undefined {
  if (!editor || document.hidden || !document.hasFocus()) return;
  const camera = editor.getCamera();
  const bounds = editor.getViewportScreenBounds();
  if (bounds.w <= 0 || bounds.h <= 0) return;
  return {
    x: camera.x,
    y: camera.y,
    z: camera.z,
    pageId: editor.getCurrentPageId(),
    screenWidth: bounds.w,
    screenHeight: bounds.h,
    cursor: { x: editor.inputs.currentPagePoint.x, y: editor.inputs.currentPagePoint.y },
  };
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
export function ReviewPresenceAvatars({ presence }: { presence: ReviewPresence[] }) {
  const { t } = useTranslation("review");
  return (
    <fieldset
      className="hidden items-center -space-x-1 sm:flex"
      aria-label={t("online", { count: presence.length })}
    >
      {presence.slice(0, 3).map((person) => (
        <span
          key={person.connectionId}
          title={person.user?.name ?? t("guest")}
          className="flex size-8 items-center justify-center rounded-full border border-border bg-muted text-xs"
        >
          {(person.user?.name ?? t("guest")).slice(0, 1)}
        </span>
      ))}
      {presence.length > 3 && (
        <span className="pl-2 text-xs text-muted-foreground">+{presence.length - 3}</span>
      )}
    </fieldset>
  );
}
export function ReviewAnchors({
  editor,
  threads,
  onSelect,
  cursor,
}: {
  editor: Editor | null;
  threads: ReviewThread[];
  onSelect: (thread: ReviewThread) => void;
  cursor?: ReviewCamera;
}) {
  const { t } = useTranslation("review");
  const [, update] = useState(0);
  useEffect(() => editor?.store.listen(() => update((value) => value + 1)), [editor]);
  if (!editor) return null;
  const ownerCursor =
    cursor?.cursor && cursor.pageId === editor.getCurrentPageId()
      ? editor.pageToScreen(cursor.cursor)
      : null;
  return (
    <div className="pointer-events-none fixed inset-0 z-200">
      {threads
        .filter((thread) => !thread.resolved)
        .map((thread, index) => {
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
      {ownerCursor && (
        <span
          className="absolute rounded-full bg-primary px-2 py-1 text-xs text-primary-foreground"
          style={{ left: ownerCursor.x, top: ownerCursor.y }}
        >
          {t("ownerCursor")}
        </span>
      )}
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
