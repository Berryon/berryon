export type HelpMenuItem = "updates" | "tutorial" | "connectAgent" | "feedback" | "shortcuts";

export interface HelpMenuState {
  open: boolean;
  highlighted: HelpMenuItem;
}

/** Trigger and content share a cancellable close timer, including the gap between them. */
export function createHelpMenuState(change: (state: HelpMenuState) => void, closeDelay: number) {
  let state: HelpMenuState = { open: false, highlighted: "updates" };
  let exiting = false;
  let active = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const cancel = () => {
    clearTimeout(timer);
    timer = undefined;
  };
  const setOpen = (open: boolean) => {
    cancel();
    if (!active || open === state.open) return;
    const highlighted = open && !exiting ? "updates" : state.highlighted;
    exiting = !open;
    state = { open, highlighted };
    change(state);
  };
  return {
    activate() {
      active = true;
    },
    dispose() {
      cancel();
      active = false;
    },
    setOpen,
    enter() {
      cancel();
      setOpen(true);
    },
    leave() {
      cancel();
      if (!active || !state.open) return;
      timer = setTimeout(() => setOpen(false), closeDelay);
    },
    highlight(highlighted: HelpMenuItem) {
      if (!active || !state.open || state.highlighted === highlighted) return;
      state = { ...state, highlighted };
      change(state);
    },
    completeExit() {
      if (!state.open) exiting = false;
    },
  };
}
