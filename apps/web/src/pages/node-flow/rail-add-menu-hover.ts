import type { CreateMenu } from "./use-node-flow-editor";

/** Both the trigger and rail menu share one delayed close, tied to that menu instance. */
export function createRailAddMenuHover({
  read,
  close: closeMenu,
  restore,
  onRestorableChange,
}: {
  read: () => { menu: CreateMenu | null; locked: boolean };
  close: () => void;
  restore: (menu: CreateMenu) => void;
  onRestorableChange: (menu: CreateMenu | null) => void;
}) {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let exiting: CreateMenu | null = null;
  const setExiting = (menu: CreateMenu | null) => {
    exiting = menu;
    onRestorableChange(menu);
  };
  const cancel = () => {
    clearTimeout(timeout);
    timeout = undefined;
  };
  const close = () => {
    cancel();
    const { menu, locked } = read();
    if (!locked && menu?.kind === "add" && menu.variant === "rail") setExiting(menu);
    else if (locked || menu) setExiting(null);
    closeMenu();
  };
  return {
    cancel,
    close,
    invalidate() {
      cancel();
      setExiting(null);
    },
    completeExit(menu: CreateMenu | null) {
      if (exiting === menu) setExiting(null);
    },
    enter() {
      cancel();
      const current = read();
      if (!exiting || current.locked || current.menu) return;
      const menu = exiting;
      setExiting(null);
      restore(menu);
    },
    leave() {
      cancel();
      const { menu, locked } = read();
      if (locked || menu?.kind !== "add" || menu.variant !== "rail") return;
      timeout = setTimeout(() => {
        timeout = undefined;
        const current = read();
        if (!current.locked && current.menu === menu) close();
      }, 100);
    },
  };
}
