import { type RefObject, useCallback, useEffect, useMemo, useState } from "react";
import type { MarketingPrompt } from "../../data";
import { readStorage, storageKey, writeStorage } from "../../lib/marketing-tools-api";
import { applyPromptVariableDefaults } from "../../lib/prompt-variable-fill";
import { fetchMarketingPromptDetail, mergeMarketingPrompts } from "./marketing-tool-prompts";
import { readPromptSlugFromHash } from "./marketing-tool-runner-helpers";

type Args = {
  pageSlug: string;
  allowExtraPrompts?: boolean;
  persistDraft?: boolean;
  promptDraftMode?: "brief" | "prompt";
  promptTextareaRef: RefObject<HTMLTextAreaElement | null>;
  prompts: MarketingPrompt[];
  runnerRef: RefObject<HTMLElement | null>;
  startBlank?: boolean;
};

const deprecatedPromptSlugRedirects: Record<string, string> = {
  "ai-generated-badge-cleanup": "automatic-watermark-cleanup",
  "date-stamp-cleanup": "automatic-watermark-cleanup",
  "diagonal-dashboard-watermark-cleanup": "automatic-watermark-cleanup",
  "owned-image-watermark-cleanup": "automatic-watermark-cleanup",
  "preview-export-watermark-cleanup": "automatic-watermark-cleanup",
  "product-overlay-cleanup": "automatic-watermark-cleanup",
};

export function useMarketingToolPrompts({
  pageSlug,
  allowExtraPrompts = true,
  persistDraft = true,
  promptDraftMode = "prompt",
  promptTextareaRef,
  prompts,
  runnerRef,
  startBlank = false,
}: Args) {
  const [extraPrompts, setExtraPrompts] = useState<MarketingPrompt[]>([]);
  const availablePrompts = useMemo(
    () => mergeMarketingPrompts(prompts, extraPrompts),
    [extraPrompts, prompts],
  );
  const firstPrompt = availablePrompts[0];
  const [selectedPromptSlug, setSelectedPromptSlug] = useState(
    startBlank ? "" : (prompts[0]?.slug ?? ""),
  );
  const selectedPrompt = selectedPromptSlug
    ? (availablePrompts.find((prompt) => prompt.slug === selectedPromptSlug) ?? firstPrompt)
    : undefined;
  const [prompt, setPrompt] = useState(
    startBlank || !firstPrompt ? "" : getInitialPromptDraft(firstPrompt, promptDraftMode),
  );
  const [hydrated, setHydrated] = useState(false);
  const draftKey = useMemo(() => storageKey(pageSlug, "draft"), [pageSlug]);
  const selectedPromptKey = useMemo(() => storageKey(pageSlug, "selected-prompt-slug"), [pageSlug]);

  const addExtraPrompt = useCallback(
    (nextPrompt: MarketingPrompt) => {
      if (prompts.some((item) => item.slug === nextPrompt.slug)) return;

      setExtraPrompts((current) => {
        const withoutExisting = current.filter((item) => item.slug !== nextPrompt.slug);
        return [...withoutExisting, nextPrompt];
      });
    },
    [prompts],
  );

  const loadExtraPrompt = useCallback(
    async (slug: string) => {
      if (!allowExtraPrompts) return null;
      try {
        const loadedPrompt = await fetchMarketingPromptDetail(slug);
        if (!loadedPrompt) return null;

        addExtraPrompt(loadedPrompt);
        return loadedPrompt;
      } catch {
        return null;
      }
    },
    [addExtraPrompt, allowExtraPrompts],
  );

  const selectPrompt = useCallback(
    (slug: string) => {
      const nextPrompt = availablePrompts.find((item) => item.slug === slug);
      if (!nextPrompt) return null;

      setSelectedPromptSlug(slug);
      if (promptDraftMode === "prompt") setPrompt(getEditablePrompt(nextPrompt));
      return nextPrompt;
    },
    [availablePrompts, promptDraftMode],
  );

  useEffect(() => {
    let cancelled = false;
    setHydrated(true);
    if (startBlank) return;

    const storedPromptSlug = readStorage(selectedPromptKey);
    const savedPromptSlug = getCurrentPromptSlug(storedPromptSlug);
    const promptWasRedirected = Boolean(storedPromptSlug && savedPromptSlug !== storedPromptSlug);
    const savedPrompt = savedPromptSlug
      ? prompts.find((item) => item.slug === savedPromptSlug)
      : undefined;
    const savedDraft = persistDraft ? readStorage(draftKey) : null;
    if (savedPrompt) {
      setSelectedPromptSlug(savedPrompt.slug);
      setPrompt(
        promptWasRedirected || !savedDraft
          ? getInitialPromptDraft(savedPrompt, promptDraftMode)
          : savedDraft,
      );
    } else if (savedPromptSlug) {
      if (savedDraft && !promptWasRedirected) setPrompt(savedDraft);
      void loadExtraPrompt(savedPromptSlug).then((loadedPrompt) => {
        if (!loadedPrompt || cancelled) return;
        setSelectedPromptSlug(loadedPrompt.slug);
        if (!savedDraft || promptWasRedirected) {
          setPrompt(getInitialPromptDraft(loadedPrompt, promptDraftMode));
        }
      });
    } else if (savedDraft) {
      setPrompt(savedDraft);
    }

    return () => {
      cancelled = true;
    };
  }, [
    draftKey,
    loadExtraPrompt,
    persistDraft,
    promptDraftMode,
    prompts,
    selectedPromptKey,
    startBlank,
  ]);

  useEffect(() => {
    if (hydrated && persistDraft) writeStorage(draftKey, prompt);
  }, [draftKey, hydrated, persistDraft, prompt]);

  useEffect(() => {
    if (hydrated && selectedPromptSlug) writeStorage(selectedPromptKey, selectedPromptSlug);
  }, [hydrated, selectedPromptKey, selectedPromptSlug]);

  useEffect(() => {
    let cancelled = false;
    const focusRunner = () => {
      window.requestAnimationFrame(() => {
        runnerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        promptTextareaRef.current?.focus({ preventScroll: true });
      });
    };

    const syncPromptFromHash = () => {
      const slug = getCurrentPromptSlug(readPromptSlugFromHash());
      if (!slug) return;

      if (selectPrompt(slug)) {
        focusRunner();
        return;
      }

      void loadExtraPrompt(slug).then((loadedPrompt) => {
        if (!loadedPrompt || cancelled) return;
        setSelectedPromptSlug(loadedPrompt.slug);
        if (promptDraftMode === "prompt") setPrompt(getEditablePrompt(loadedPrompt));
        focusRunner();
      });
    };

    syncPromptFromHash();
    window.addEventListener("hashchange", syncPromptFromHash);
    return () => {
      cancelled = true;
      window.removeEventListener("hashchange", syncPromptFromHash);
    };
  }, [loadExtraPrompt, promptDraftMode, promptTextareaRef, runnerRef, selectPrompt]);

  return {
    availablePrompts,
    draftKey,
    hydrated,
    prompt,
    selectPrompt,
    selectedPrompt,
    selectedPromptKey,
    selectedPromptSlug,
    setPrompt,
  };
}

function getEditablePrompt(prompt: MarketingPrompt) {
  return applyPromptVariableDefaults(prompt.prompt);
}

function getInitialPromptDraft(prompt: MarketingPrompt, mode: "brief" | "prompt") {
  return mode === "brief" ? "" : getEditablePrompt(prompt);
}

export function getCurrentPromptSlug(slug: string | null) {
  if (!slug) return "";
  return deprecatedPromptSlugRedirects[slug] ?? slug;
}
