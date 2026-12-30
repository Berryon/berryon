import type { GenerationTaskStatusUpdate } from "@repo/shared";
import { create } from "zustand";

interface InputUploadsState {
  percents: Readonly<Record<string, number>>;
  record: (tasks: readonly Pick<GenerationTaskStatusUpdate, "id" | "inputUploadPercent">[]) => void;
}

export const useInputUploads = create<InputUploadsState>((set) => ({
  percents: {},
  record: (tasks) =>
    set((state) => {
      if (
        tasks.every(
          ({ id, inputUploadPercent }) => state.percents[id] === (inputUploadPercent ?? undefined),
        )
      )
        return state;
      const percents = { ...state.percents };
      for (const { id, inputUploadPercent } of tasks) {
        if (inputUploadPercent == null) delete percents[id];
        else percents[id] = inputUploadPercent;
      }
      return { percents };
    }),
}));
