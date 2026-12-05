import type { AgentQuestionCandidate } from "@repo/shared";
import type { Editor } from "tldraw";
import { create } from "zustand";

interface QuestionCanvasPick {
  ownerId: string;
  projectId: string;
  editor: Editor;
  candidates: AgentQuestionCandidate[];
  onPick: (candidate: AgentQuestionCandidate) => void;
  onStale: () => void;
  onDismiss: () => void;
}

interface QuestionCanvasPickStore {
  pick: QuestionCanvasPick | null;
  open: (pick: QuestionCanvasPick) => void;
  close: (ownerId: string) => void;
}

export const useAgentQuestionCanvasPick = create<QuestionCanvasPickStore>((set) => ({
  pick: null,
  open: (pick) => set({ pick }),
  close: (ownerId) => set((state) => (state.pick?.ownerId === ownerId ? { pick: null } : state)),
}));
