import { toast as defaultToast } from "sonner";
import type { Editor, TLShapeId, TLShapePartial } from "tldraw";
import { i18n as defaultI18n } from "@/i18n";

// TLAssetPartial is not re-exported by tldraw; derive it from the Editor method signature.
type TLAssetPartial = Parameters<Editor["createAssets"]>[0][number];

// Reporter indirection so we can unit-test via dependency injection without
// pulling in a module mocker. Production paths use the defaults.
type Reporters = {
  toastError: (message: string) => void;
  consoleError: (...args: unknown[]) => void;
  translate: (key: string) => string;
  getNow: () => number;
};

const defaultReporters: Reporters = {
  toastError: (message) => defaultToast.error(message),
  consoleError: (...args) => console.error(...args),
  translate: (key) => defaultI18n.t(key),
  getNow: () => Date.now(),
};

let reporters: Reporters = { ...defaultReporters };

export function __setReportersForTesting(r: Partial<Reporters>) {
  reporters = { ...reporters, ...r };
}

export function __resetReportersForTesting() {
  reporters = { ...defaultReporters };
}

// Dedup so a loop of failures does not flood the user with toasts.
const DEDUP_WINDOW_MS = 2000;
const lastToastByMessage = new Map<string, number>();

export function __resetSafeTldrawDedupForTesting() {
  lastToastByMessage.clear();
}

function reportFailure(op: string, error: unknown, payload: unknown, notify = true) {
  reporters.consoleError(`[safe-tldraw] ${op} failed`, error, payload);
  if (!notify) return;
  const message =
    error instanceof Error ? error.message : typeof error === "string" ? error : "unknown";
  const now = reporters.getNow();
  const last = lastToastByMessage.get(message) ?? 0;
  if (now - last < DEDUP_WINDOW_MS) return;
  lastToastByMessage.set(message, now);
  reporters.toastError(reporters.translate("common:errors.operationFailed"));
}

export function safeCreateShape(editor: Editor, partial: TLShapePartial, notify = true): boolean {
  try {
    editor.createShape(partial);
    return true;
  } catch (error) {
    reportFailure("createShape", error, partial, notify);
    return false;
  }
}

export function safeUpdateShape(editor: Editor, partial: TLShapePartial, notify = true): boolean {
  try {
    editor.updateShape(partial);
    return true;
  } catch (error) {
    reportFailure("updateShape", error, partial, notify);
    return false;
  }
}

export function safeCreateAssets(editor: Editor, assets: TLAssetPartial[], notify = true): boolean {
  try {
    editor.createAssets(assets);
    return true;
  } catch (error) {
    reportFailure("createAssets", error, assets, notify);
    return false;
  }
}

export function safeDeleteShape(editor: Editor, id: TLShapeId, notify = true): boolean {
  try {
    editor.deleteShape(id);
    return true;
  } catch (error) {
    reportFailure("deleteShape", error, id, notify);
    return false;
  }
}
