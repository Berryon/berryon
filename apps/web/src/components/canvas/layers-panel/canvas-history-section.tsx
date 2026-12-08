import {
  ArrowCounterClockwiseIcon,
  CaretDownIcon,
  CaretRightIcon,
  ClockCounterClockwiseIcon,
} from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Editor } from "tldraw";
import { create } from "zustand";
import { requestCanvasSave } from "@/lib/canvas-events";
import {
  type CanvasHistoryEntry,
  pushCanvasHistoryEntry,
  summarizeStoreChanges,
} from "@/lib/canvas-history-tracker";
import { cn } from "@/lib/utils";

// Drags and resizes emit a store change per frame; fold repeats of one summary into one row.
const COALESCE_MS = 1200;

interface CanvasHistoryState {
  editor: Editor | null;
  entries: CanvasHistoryEntry[];
  suppressed: boolean;
  reset: (editor: Editor) => void;
  record: (entry: Omit<CanvasHistoryEntry, "id">) => void;
  dropNewest: (count: number) => void;
  setSuppressed: (suppressed: boolean) => void;
}

const useCanvasHistoryStore = create<CanvasHistoryState>()((set, get) => ({
  editor: null,
  entries: [],
  suppressed: false,
  reset: (editor) => {
    if (get().editor !== editor) set({ editor, entries: [] });
  },
  record: (entry) =>
    set((state) => {
      const newest = state.entries[0];
      if (
        newest &&
        newest.summary === entry.summary &&
        newest.action === entry.action &&
        entry.timestamp - newest.timestamp < COALESCE_MS
      ) {
        return { entries: [{ ...newest, timestamp: entry.timestamp }, ...state.entries.slice(1)] };
      }
      return {
        entries: pushCanvasHistoryEntry(state.entries, { ...entry, id: crypto.randomUUID() }),
      };
    }),
  dropNewest: (count) => set((state) => ({ entries: state.entries.slice(count) })),
  setSuppressed: (suppressed) => set({ suppressed }),
}));

// One store listener per editor, however many surfaces ask for the recorder.
let recorder: { editor: Editor; refs: number; stop: () => void } | null = null;

function startRecording(editor: Editor) {
  if (recorder?.editor === editor) {
    recorder.refs++;
  } else {
    recorder?.stop();
    useCanvasHistoryStore.getState().reset(editor);
    const stop = editor.store.listen(
      (entry) => {
        const state = useCanvasHistoryStore.getState();
        if (state.suppressed) return;
        const summary = summarizeStoreChanges(entry.changes);
        if (!summary) return;
        // The tracker summary is English ("Added image"); keep the subject for localized display.
        const subject = summary.count === 1 ? summary.summary.split(" ").slice(1).join(" ") : "";
        state.record({
          action: summary.action,
          summary: summary.summary,
          detail: subject || undefined,
          timestamp: Date.now(),
          // Shape count for the plural label; one row still maps to one undo step.
          undoStepsFromTip: summary.count,
        });
      },
      { source: "user", scope: "document" },
    );
    recorder = { editor, refs: 1, stop };
  }
  return () => {
    if (!recorder || recorder.editor !== editor) return;
    recorder.refs--;
    if (recorder.refs > 0) return;
    recorder.stop();
    recorder = null;
  };
}

/**
 * Records user document edits while mounted, so the History list is already populated when
 * the Layers drawer opens.
 */
export function useCanvasHistoryRecorder(editor: Editor) {
  useEffect(() => startRecording(editor), [editor]);
}

function formatTime(timestamp: number, language: string) {
  return new Date(timestamp).toLocaleTimeString(language, {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function CanvasHistorySection({ editor }: { editor: Editor }) {
  const { t, i18n } = useTranslation("canvas");
  const entries = useCanvasHistoryStore((state) => state.entries);
  const [expanded, setExpanded] = useState(false);
  useCanvasHistoryRecorder(editor);

  const label = (entry: CanvasHistoryEntry) => {
    const verb = { add: "added", update: "updated", remove: "removed", batch: "changed" }[
      entry.action
    ];
    const subject = entry.detail
      ? t(`workspaceDrawers.history.shapeTypes.${entry.detail}`, {
          defaultValue: t("workspaceDrawers.history.shapeTypes.shape"),
        })
      : t("workspaceDrawers.history.shapes", {
          count: entry.undoStepsFromTip ?? 0,
        });
    return t(`workspaceDrawers.history.${verb}`, { subject });
  };

  // Each recorded row stands for one undo step; walking back n rows undoes n times.
  const undoTo = (index: number) => {
    if (index <= 0) return;
    const store = useCanvasHistoryStore.getState();
    store.setSuppressed(true);
    try {
      editor.run(() => {
        for (let step = 0; step < index && editor.getCanUndo(); step++) editor.undo();
      });
      // Store listeners fire on the next frame; flush now so the recorder still sees the
      // suppression flag and the undo steps do not come back as new "Removed …" rows.
      editor.store._flushHistory();
    } finally {
      store.setSuppressed(false);
    }
    store.dropNewest(index);
    requestCanvasSave();
  };

  return (
    <section className="mb-2 rounded-[10px] border border-border/60 bg-background/30">
      <button
        type="button"
        aria-expanded={expanded}
        aria-label={t(
          expanded ? "workspaceDrawers.history.collapse" : "workspaceDrawers.history.expand",
        )}
        onClick={() => setExpanded((value) => !value)}
        className="flex h-8 w-full items-center gap-1.5 rounded-[10px] px-2 text-left text-[12px] font-medium text-foreground transition-colors hover:bg-accent/50 focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
      >
        {expanded ? (
          <CaretDownIcon className="h-3 w-3 text-muted-foreground" />
        ) : (
          <CaretRightIcon className="h-3 w-3 text-muted-foreground" />
        )}
        <ClockCounterClockwiseIcon className="h-3.5 w-3.5 text-muted-foreground" />
        <span className="flex-1">{t("workspaceDrawers.history.title")}</span>
        {entries.length > 0 ? (
          <span className="text-[11px] font-normal text-muted-foreground tabular-nums">
            {entries.length}
          </span>
        ) : null}
      </button>
      {expanded ? (
        entries.length === 0 ? (
          <p className="px-3 pt-1 pb-3 text-[11px] text-muted-foreground">
            {t("workspaceDrawers.history.empty")}
          </p>
        ) : (
          <ol className="max-h-44 space-y-0.5 overflow-y-auto px-1 pb-1">
            {entries.map((entry, index) => (
              <li key={entry.id}>
                <button
                  type="button"
                  disabled={index === 0}
                  title={index === 0 ? undefined : t("workspaceDrawers.history.undoTo")}
                  onClick={() => undoTo(index)}
                  className={cn(
                    "group/history flex h-7 w-full items-center gap-2 rounded-[6px] px-2 text-left text-[11px] transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring",
                    index === 0
                      ? "cursor-default bg-accent/60 text-foreground"
                      : "text-muted-foreground hover:bg-accent/50 hover:text-foreground",
                  )}
                >
                  <span className="min-w-0 flex-1 truncate">{label(entry)}</span>
                  {index === 0 ? (
                    <span className="shrink-0 text-[10px] text-muted-foreground">
                      {t("workspaceDrawers.history.current")}
                    </span>
                  ) : (
                    <>
                      <span className="shrink-0 tabular-nums group-hover/history:hidden">
                        {formatTime(entry.timestamp, i18n.language)}
                      </span>
                      <ArrowCounterClockwiseIcon className="hidden h-3 w-3 shrink-0 group-hover/history:block" />
                    </>
                  )}
                </button>
              </li>
            ))}
          </ol>
        )
      ) : null}
    </section>
  );
}
