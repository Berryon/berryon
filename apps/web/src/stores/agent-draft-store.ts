import { create } from "zustand";

const useAgentDraftStore = create<{ requestId: string | null; text: string }>()(() => ({
  requestId: null,
  text: "",
}));

let queued: { requestId: string; text: string } | null = null;
let frame: number | null = null;

export function applyAgentDraft(
  requestId: string,
  { reset = false, text = "" }: { reset?: boolean; text?: string },
) {
  const current = queued ?? useAgentDraftStore.getState();
  const base = reset || current.requestId !== requestId ? "" : current.text;
  if (!base && !text) {
    clearAgentDraft();
    return;
  }
  queued = { requestId, text: base + text };
  frame ??= requestAnimationFrame(() => {
    frame = null;
    if (queued) useAgentDraftStore.setState(queued);
    queued = null;
  });
}

export function clearAgentDraft() {
  if (frame !== null) cancelAnimationFrame(frame);
  frame = null;
  queued = null;
  if (useAgentDraftStore.getState().text)
    useAgentDraftStore.setState({ requestId: null, text: "" });
}

export function getAgentDraft() {
  return useAgentDraftStore.getState();
}

export function useAgentDraft(requestId: string | undefined, isWorking: boolean) {
  return useAgentDraftStore((state) =>
    isWorking && requestId && state.requestId === requestId ? state.text : "",
  );
}
