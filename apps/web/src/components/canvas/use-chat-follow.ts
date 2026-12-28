import { useCallback, useLayoutEffect, useRef, useState } from "react";

const SCROLL_FOLLOW_THRESHOLD = 48;

export function isChatAtBottom(
  el: Pick<HTMLElement, "scrollHeight" | "scrollTop" | "clientHeight">,
) {
  return el.scrollHeight - el.scrollTop - el.clientHeight <= SCROLL_FOLLOW_THRESHOLD;
}

export function useChatFollow(hasContent: boolean, scrollRequest: number) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const lastScrollRequestRef = useRef(scrollRequest);
  const followRef = useRef(false);
  const [isFollowEnabled, setIsFollowEnabled] = useState(false);

  const updateFollowEnabled = useCallback((enabled: boolean) => {
    followRef.current = enabled;
    setIsFollowEnabled(enabled);
  }, []);

  const jumpToBottom = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    updateFollowEnabled(true);
  }, [updateFollowEnabled]);

  useLayoutEffect(() => {
    const el = scrollRef.current;
    const content = contentRef.current;
    if (!el || !content || !hasContent) return;
    const observer = new ResizeObserver(() => {
      if (followRef.current) {
        el.scrollTop = el.scrollHeight;
      }
    });
    observer.observe(content);
    return () => observer.disconnect();
  }, [hasContent]);

  useLayoutEffect(() => {
    if (scrollRequest === lastScrollRequestRef.current) return;
    const el = scrollRef.current;
    if (!el || !hasContent) return;
    lastScrollRequestRef.current = scrollRequest;
    el.scrollTop = el.scrollHeight;
    updateFollowEnabled(true);
  }, [scrollRequest, hasContent, updateFollowEnabled]);

  return { scrollRef, contentRef, isFollowEnabled, updateFollowEnabled, jumpToBottom };
}
