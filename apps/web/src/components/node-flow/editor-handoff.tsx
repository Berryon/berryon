import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  createNodeFlowEditorZip,
  exportNodeFlowEditorHandoff,
  NodeFlowEditorHandoffError,
  type NodeFlowEditorHandoffFormat,
  type NodeFlowEditorHandoffReadme,
} from "@/lib/node-flow-editor-handoff";
import type { NodeFlowTimelinePlan } from "@/lib/node-flow-timeline";

export type NodeFlowEditorHandoffSink = (
  format: NodeFlowEditorHandoffFormat,
  plan: NodeFlowTimelinePlan,
  signal: AbortSignal,
) => Promise<{ fileName: string; blob: Blob }>;

export interface NodeFlowEditorHandoffProps {
  plan: NodeFlowTimelinePlan;
  onExport?: NodeFlowEditorHandoffSink;
}

type HandoffState =
  | { kind: "idle" }
  | { kind: "preparing"; format: NodeFlowEditorHandoffFormat }
  | { kind: "done"; format: NodeFlowEditorHandoffFormat; url: string; fileName: string }
  | {
      kind: "error";
      format: NodeFlowEditorHandoffFormat;
      code?: string;
      fileName?: string | null;
    };

function readmeFor(t: (key: string) => string): NodeFlowEditorHandoffReadme {
  return {
    title: t("timeline.editorReadme.title"),
    intro: t("timeline.editorReadme.intro"),
    notes: t("timeline.editorReadme.notes"),
    fade: t("timeline.editorReadme.fade"),
    ducking: t("timeline.editorReadme.ducking"),
    captionsDefaultStyle: t("timeline.editorReadme.captionsDefaultStyle"),
    mediaList: t("timeline.editorReadme.mediaList"),
    relink: t("timeline.editorReadme.relink"),
    capcutExperimental: t("timeline.editorReadme.capcutExperimental"),
    capcutSuggestXml: t("timeline.editorReadme.capcutSuggestXml"),
  };
}

export function NodeFlowEditorHandoff({ plan, onExport }: NodeFlowEditorHandoffProps) {
  const { t } = useTranslation("nodeFlow");
  const [state, setState] = useState<HandoffState>({ kind: "idle" });
  const controllerRef = useRef<AbortController | null>(null);
  const objectUrl = state.kind === "done" ? state.url : null;

  useEffect(
    () => () => {
      controllerRef.current?.abort();
      if (objectUrl && typeof URL.revokeObjectURL === "function") URL.revokeObjectURL(objectUrl);
    },
    [objectUrl],
  );

  const run = async (format: NodeFlowEditorHandoffFormat) => {
    if (state.kind === "preparing" || plan.shots.length === 0) return;
    const controller = new AbortController();
    controllerRef.current?.abort();
    controllerRef.current = controller;
    setState({ kind: "preparing", format });
    try {
      const sink =
        onExport ??
        (async (
          target: NodeFlowEditorHandoffFormat,
          targetPlan: NodeFlowTimelinePlan,
          signal: AbortSignal,
        ) => {
          const deps = {
            fetchBlob: async (url: string, inner?: AbortSignal) => {
              const response = await fetch(url, { mode: "cors", signal: inner ?? signal });
              if (!response.ok) return null;
              return await response.blob();
            },
            createZip: (files: readonly { fileName: string; blob: Blob }[]) =>
              createNodeFlowEditorZip(target, files),
            resolveUrl: (url: string) =>
              url.startsWith("/") ? new URL(url, window.location.origin).toString() : url,
            probeAudioDuration: async (url: string, inner?: AbortSignal) => {
              const response = await fetch(url, { mode: "cors", signal: inner ?? signal });
              if (!response.ok) return null;
              const arrayBuffer = await response.arrayBuffer();
              const context = new OfflineAudioContext(1, 1, 48_000);
              const decoded = await context.decodeAudioData(arrayBuffer);
              return decoded.duration;
            },
          };
          const result = await exportNodeFlowEditorHandoff(targetPlan, target, deps, {
            signal,
            readme: readmeFor(t),
          });
          return { fileName: result.fileName, blob: result.blob };
        });
      const result = await sink(format, plan, controller.signal);
      const url = typeof URL.createObjectURL === "function" ? URL.createObjectURL(result.blob) : "";
      setState({ kind: "done", format, url, fileName: result.fileName });
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof NodeFlowEditorHandoffError) {
        setState({ kind: "error", format, code: error.code, fileName: error.fileName });
      } else {
        setState({ kind: "error", format });
      }
    }
  };

  const cancel = () => {
    controllerRef.current?.abort();
    setState({ kind: "idle" });
  };

  const errorText = (error: HandoffState & { kind: "error" }): string => {
    if (error.code === "no-shots") return t("timeline.editorHandoff.errors.noShots");
    if (error.code === "media-download-failed")
      return t("timeline.editorHandoff.errors.mediaDownloadFailed", { name: error.fileName ?? "" });
    if (error.code === "media-duration-failed")
      return t("timeline.editorHandoff.errors.mediaDurationFailed", { name: error.fileName ?? "" });
    return t("timeline.editorHandoff.failed");
  };

  return (
    <div className="nf-timeline-editor-handoff flex flex-col gap-2" data-editor-handoff="true">
      <div className="nf-timeline-footer-row">
        <span className="nf-timeline-transition-label">{t("timeline.editorHandoff.title")}</span>
      </div>
      <div className="nf-timeline-footer-row">
        <button
          type="button"
          className="nf-timeline-transition-option disabled:opacity-50"
          data-editor-handoff-fcpxml="true"
          disabled={state.kind === "preparing"}
          onClick={() => void run("fcpxml")}
        >
          {t("timeline.editorHandoff.fcpxml")}
        </button>
        <button
          type="button"
          className="nf-timeline-transition-option disabled:opacity-50"
          data-editor-handoff-capcut="true"
          disabled={state.kind === "preparing"}
          onClick={() => void run("capcut")}
        >
          {t("timeline.editorHandoff.capcut")}
        </button>
      </div>
      <p className="nf-timeline-hint">{t("timeline.editorHandoff.capcutHint")}</p>
      {state.kind === "preparing" && (
        <div className="nf-timeline-footer-row">
          <span className="nf-timeline-shot-duration">{t("timeline.editorHandoff.preparing")}</span>
          <button
            type="button"
            className="nf-timeline-transition-option"
            data-editor-handoff-cancel="true"
            onClick={cancel}
          >
            {t("cancel")}
          </button>
        </div>
      )}
      {state.kind === "done" && (
        <div className="nf-timeline-result" data-editor-handoff-result="true">
          <a
            className="nf-timeline-download"
            data-editor-handoff-download="true"
            href={state.url}
            download={state.fileName}
          >
            {t("timeline.download")}
          </a>
        </div>
      )}
      {state.kind === "error" && (
        <p className="nf-timeline-error" role="alert" data-editor-handoff-error="true">
          {errorText(state)}
        </p>
      )}
    </div>
  );
}
