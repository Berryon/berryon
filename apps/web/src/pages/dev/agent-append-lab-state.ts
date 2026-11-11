export type AppendScenario = "working" | "queued" | "paused";
export type LabDraft = { text: string; reference: boolean; image: boolean; skill: boolean };
export type LabMessage = LabDraft & { id: number };
export type PauseReason = "stopped" | "failed" | "limit" | "reloaded";
type RunStatus = "working" | "completed" | PauseReason;
export type LabRun = {
  message: LabMessage;
  status: RunStatus;
  pendingSteers: LabMessage[];
  followups: LabMessage[];
};
export type LabNotice =
  | "queued"
  | "queuedPaused"
  | "sent"
  | "full"
  | "duplicate"
  | "edited"
  | "deleted"
  | "cleared"
  | "resumed"
  | "paused"
  | "ended"
  | "completed"
  | "steerAccepted"
  | "steerApplied"
  | "emptyEdit"
  | "stepRequired";
export type AppendLabState = {
  draft: LabDraft;
  queue: LabMessage[];
  runs: LabRun[];
  pause: PauseReason | null;
  nextId: number;
  notice: LabNotice | null;
  noticeSequence: number;
};
export type LabAction =
  | { type: "draft"; draft: Partial<LabDraft> }
  | { type: "submit" }
  | { type: "steer"; source: "draft" | "all" }
  | { type: "steer"; source: "item"; id: number }
  | { type: "nextStep" }
  | { type: "end"; status: "completed" | "stopped" | "failed" | "limit" }
  | { type: "reload" }
  | { type: "edit"; id: number; text: string }
  | { type: "delete"; id: number }
  | { type: "clear" }
  | { type: "resume" };

export const emptyDraft = (): LabDraft => ({
  text: "",
  reference: false,
  image: false,
  skill: false,
});
export const hasDraft = (draft: LabDraft) =>
  Boolean(draft.text.trim() || draft.reference || draft.image || draft.skill);
export const isLabWorking = (state: AppendLabState) => state.runs.at(-1)?.status === "working";
const fingerprint = (message: LabDraft) =>
  JSON.stringify([message.text.trim(), message.reference, message.image, message.skill]);
const runFor = (message: LabMessage, status: RunStatus = "working"): LabRun => ({
  message,
  status,
  pendingSteers: [],
  followups: [],
});

export function createAppendLabState(
  scenario: AppendScenario,
  examples: [string, string, string],
): AppendLabState {
  const message = (id: number, text: string): LabMessage => ({ ...emptyDraft(), id, text });
  const queue = scenario === "working" ? [] : [message(2, examples[1])];
  if (scenario === "paused") queue.push(message(3, examples[2]));
  return {
    draft: emptyDraft(),
    queue,
    runs: [runFor(message(1, examples[0]), scenario === "paused" ? "limit" : "working")],
    pause: scenario === "paused" ? "limit" : null,
    nextId: 4,
    notice: null,
    noticeSequence: 0,
  };
}

function announce(state: AppendLabState, notice: LabNotice): AppendLabState {
  return { ...state, notice, noticeSequence: state.noticeSequence + 1 };
}
function updateRun(state: AppendLabState, update: (run: LabRun) => LabRun): AppendLabState {
  return {
    ...state,
    runs: state.runs.map((run, index) => (index === state.runs.length - 1 ? update(run) : run)),
  };
}
function sendHead(state: AppendLabState): AppendLabState {
  const [head, ...queue] = state.queue;
  if (!head) return state;
  return announce(
    {
      ...state,
      queue,
      pause: queue.length ? state.pause : null,
      runs: [...state.runs, runFor(head)],
    },
    "sent",
  );
}

export function appendLabReducer(state: AppendLabState, action: LabAction): AppendLabState {
  switch (action.type) {
    case "draft":
      return { ...state, draft: { ...state.draft, ...action.draft } };
    case "submit": {
      if (!hasDraft(state.draft)) return state;
      const message = { ...state.draft, text: state.draft.text.trim(), id: state.nextId };
      if (!isLabWorking(state)) {
        return announce(
          {
            ...state,
            draft: emptyDraft(),
            nextId: state.nextId + 1,
            runs: [...state.runs, runFor(message)],
          },
          "sent",
        );
      }
      if (state.queue.some((item) => fingerprint(item) === fingerprint(message)))
        return announce(state, "duplicate");
      if (state.queue.length === 3) return announce(state, "full");
      return announce(
        {
          ...state,
          queue: [...state.queue, message],
          draft: emptyDraft(),
          nextId: state.nextId + 1,
        },
        state.pause ? "queuedPaused" : "queued",
      );
    }
    case "steer": {
      if (!isLabWorking(state)) return state;
      let messages: LabMessage[];
      if (action.source === "draft") {
        if (!hasDraft(state.draft)) return state;
        messages = [{ ...state.draft, text: state.draft.text.trim(), id: state.nextId }];
      } else if (action.source === "item") {
        messages = state.queue.filter((item) => item.id === action.id);
      } else messages = state.queue;
      if (!messages.length) return state;
      const queue = state.queue.filter(
        (item) => !messages.some((message) => message.id === item.id),
      );
      return announce(
        updateRun(
          {
            ...state,
            queue,
            pause: queue.length ? state.pause : null,
            draft: action.source === "draft" ? emptyDraft() : state.draft,
            nextId: action.source === "draft" ? state.nextId + 1 : state.nextId,
          },
          (run) => ({ ...run, pendingSteers: [...run.pendingSteers, ...messages] }),
        ),
        "steerAccepted",
      );
    }
    case "nextStep": {
      if (!isLabWorking(state) || !state.runs.at(-1)?.pendingSteers.length) return state;
      return announce(
        updateRun(state, (run) => ({
          ...run,
          followups: [...run.followups, ...run.pendingSteers],
          pendingSteers: [],
        })),
        "steerApplied",
      );
    }
    case "end": {
      if (!isLabWorking(state)) return state;
      if (action.status === "completed" && state.runs.at(-1)?.pendingSteers.length)
        return announce(state, "stepRequired");
      const finished = updateRun(state, (run) => ({ ...run, status: action.status }));
      if (action.status !== "completed")
        return announce(
          { ...finished, pause: state.queue.length ? (state.pause ?? action.status) : null },
          state.queue.length ? "paused" : "ended",
        );
      if (!finished.pause && finished.queue.length) return sendHead(finished);
      return announce(finished, "completed");
    }
    case "reload":
      return announce(
        updateRun({ ...state, pause: state.queue.length ? "reloaded" : null }, (run) => ({
          ...run,
          status: isLabWorking(state) ? "reloaded" : run.status,
        })),
        state.queue.length ? "paused" : "ended",
      );
    case "edit": {
      const item = state.queue.find((message) => message.id === action.id);
      if (!item) return state;
      if (!action.text.trim()) return announce(state, "emptyEdit");
      const updated = { ...item, text: action.text.trim() };
      if (
        state.queue.some(
          (other) => other.id !== item.id && fingerprint(other) === fingerprint(updated),
        )
      )
        return announce(state, "duplicate");
      return announce(
        {
          ...state,
          queue: state.queue.map((message) => (message.id === item.id ? updated : message)),
        },
        "edited",
      );
    }
    case "delete": {
      const queue = state.queue.filter((message) => message.id !== action.id);
      return announce({ ...state, queue, pause: queue.length ? state.pause : null }, "deleted");
    }
    case "clear":
      return announce({ ...state, queue: [], pause: null }, "cleared");
    case "resume": {
      const resumed = { ...state, pause: null };
      if (!isLabWorking(resumed)) return sendHead(resumed);
      return announce(resumed, "resumed");
    }
  }
}
