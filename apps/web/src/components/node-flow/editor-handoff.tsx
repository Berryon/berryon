import {
  CaretDownIcon,
  DownloadSimpleIcon,
  FilmStripIcon,
  FolderSimpleIcon,
  VideoCameraIcon,
  XIcon,
} from "@phosphor-icons/react";
import { type Ref, useEffect, useImperativeHandle, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Shimmer } from "@/components/ui/shimmer";
import {
  createNodeFlowEditorZip,
  exportNodeFlowEditorHandoff,
  NodeFlowEditorHandoffError,
  type NodeFlowEditorHandoffFormat,
  type NodeFlowEditorHandoffReadme,
} from "@/lib/node-flow-editor-handoff";
import {
  canExportNodeFlowFilmMp4,
  exportNodeFlowTimelineFilm,
  getNodeFlowFilmFileName,
  type NodeFlowFilmExportProgress,
} from "@/lib/node-flow-film-export";
import type { NodeFlowTimelinePlan } from "@/lib/node-flow-timeline";
import type { NodeFlowTimelineExport, NodeFlowTimelineHandle } from "./timeline";

export type NodeFlowEditorHandoffSink = (
  format: NodeFlowEditorHandoffFormat,
  plan: NodeFlowTimelinePlan,
  signal: AbortSignal,
) => Promise<{ fileName: string; blob: Blob }>;

export interface NodeFlowEditorHandoffProps {
  plan: NodeFlowTimelinePlan;
  onExport?: NodeFlowEditorHandoffSink;
  film?: {
    sink?: NodeFlowTimelineExport;
    handleRef?: Ref<NodeFlowTimelineHandle>;
    onBusy?: (busy: boolean) => void;
    pause: () => void;
    pendingAudio?: number;
    confirmPending?: (count: number) => Promise<boolean>;
  };
}

type Format = NodeFlowEditorHandoffFormat | "film";
type HandoffState =
  | { kind: "idle" }
  | { kind: "preparing"; format: Format; progress?: NodeFlowFilmExportProgress }
  | { kind: "done"; format: Format; url: string; fileName: string }
  | {
      kind: "error";
      format: Format;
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
    capcutFolder: t("timeline.editorReadme.capcutFolder"),
    capcutExperimental: t("timeline.editorReadme.capcutExperimental"),
    capcutSuggestXml: t("timeline.editorReadme.capcutSuggestXml"),
  };
}

export function NodeFlowEditorHandoff({ plan, onExport, film }: NodeFlowEditorHandoffProps) {
  const { t } = useTranslation("nodeFlow");
  const [state, setState] = useState<HandoffState>({ kind: "idle" });
  const controllerRef = useRef<AbortController | null>(null);
  const objectUrl = state.kind === "done" ? state.url : null;

  useEffect(() => () => controllerRef.current?.abort(), []);
  useEffect(
    () => () => {
      if (objectUrl) URL.revokeObjectURL?.(objectUrl);
    },
    [objectUrl],
  );

  const latest = useRef(plan);
  latest.current = plan;
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const asking = useRef(false);

  const run = async (format: Format) => {
    if (state.kind === "preparing" || plan.shots.length === 0 || asking.current) return;
    film?.pause();
    if (film?.pendingAudio && film.confirmPending) {
      asking.current = true;
      const accepted = await film.confirmPending(film.pendingAudio).finally(() => {
        asking.current = false;
      });
      if (!accepted || !mounted.current || latest.current.shots.length === 0) return;
    }
    const current = latest.current;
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
            readSound: async (media: Blob) => {
              const context = new OfflineAudioContext(1, 1, 48_000);
              const decoded = await media
                .arrayBuffer()
                .then((bytes) => context.decodeAudioData(bytes))
                .catch(() => null);
              return decoded && { seconds: decoded.duration, channels: decoded.numberOfChannels };
            },
          };
          return exportNodeFlowEditorHandoff(targetPlan, target, deps, {
            signal,
            readme: readmeFor(t),
          });
        });
      const exportFilm = async () => {
        let last = -1;
        const result = await (film?.sink ?? exportNodeFlowTimelineFilm)(
          current,
          (progress) => {
            const percent = Math.floor(
              (progress.completedSeconds / Math.max(progress.totalSeconds, 0.001)) * 100,
            );
            if (controller.signal.aborted || (last === percent && progress.phase === "rendering"))
              return;
            last = percent;
            setState({ kind: "preparing", format, progress });
          },
          { quality: current.exportQuality, signal: controller.signal },
        );
        return { blob: result.blob, fileName: getNodeFlowFilmFileName(current, result.mimeType) };
      };
      const result =
        format === "film" ? await exportFilm() : await sink(format, current, controller.signal);
      if (controller.signal.aborted) return;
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
    if (error.format === "film") return t("timeline.exportFailed");
    if (error.code === "no-shots") return t("timeline.editorHandoff.errors.noShots");
    if (error.code === "media-download-failed")
      return t("timeline.editorHandoff.errors.mediaDownloadFailed", { name: error.fileName ?? "" });
    if (error.code === "media-duration-failed")
      return t("timeline.editorHandoff.errors.mediaDurationFailed", { name: error.fileName ?? "" });
    return t("timeline.editorHandoff.failed");
  };

  const trigger = useRef<HTMLButtonElement>(null);
  useImperativeHandle(film?.handleRef, () => ({
    exportFilm: () => void run("film"),
    revealExport: () => trigger.current?.focus(),
  }));
  const busy = state.kind === "preparing";
  const onBusy = film?.onBusy;
  useEffect(() => {
    onBusy?.(busy);
  }, [busy, onBusy]);
  const progress = state.kind === "preparing" ? state.progress : null;
  const percent = progress
    ? Math.floor((100 * progress.completedSeconds) / Math.max(0.001, progress.totalSeconds))
    : 0;
  const projects = (["fcpxml", "capcut"] as const).map((format) => {
    const content = (
      <>
        {format === "fcpxml" ? <FolderSimpleIcon /> : <FilmStripIcon />}
        {t(`timeline.editorHandoff.${format}`)}
      </>
    );
    const props = {
      [`data-editor-handoff-${format}`]: "true",
      title: format === "capcut" ? t("timeline.editorHandoff.capcutHint") : undefined,
    };
    return film ? (
      <DropdownMenuItem key={format} {...props} onSelect={() => void run(format)}>
        {content}
      </DropdownMenuItem>
    ) : (
      <Button
        key={format}
        {...props}
        variant="ghost"
        disabled={busy}
        onClick={() => void run(format)}
      >
        {content}
      </Button>
    );
  });
  return (
    <div className="flex items-center gap-2 text-xs" data-editor-handoff>
      {state.kind === "preparing" && (
        <>
          <Shimmer
            role="progressbar"
            aria-label={t("timeline.exporting")}
            aria-valuenow={progress?.phase === "rendering" ? percent : undefined}
          >
            {progress && progress.phase !== "loading"
              ? t("timeline.rendering", { percent })
              : progress
                ? t("timeline.preparing", { index: progress.shotIndex, count: progress.shotCount })
                : t("timeline.editorHandoff.preparing")}
          </Shimmer>
          <Button
            size="sm"
            variant="secondary"
            className="h-8 rounded-full text-xs"
            data-editor-handoff-cancel
            onClick={cancel}
          >
            {t("cancel")}
          </Button>
        </>
      )}
      {state.kind === "done" && (
        <Button asChild variant="secondary" size="sm" className="h-8 rounded-full text-xs">
          <a data-editor-handoff-download href={state.url} download={state.fileName}>
            <DownloadSimpleIcon />
            {t("timeline.download")} · {state.fileName.split(".").pop()?.toUpperCase()}
          </a>
        </Button>
      )}
      {state.kind === "error" && (
        <div
          className="flex items-center gap-1 text-destructive max-sm:absolute max-sm:inset-x-2 max-sm:top-14 max-sm:rounded-xl max-sm:bg-popover max-sm:p-2"
          role="alert"
          data-editor-handoff-error
        >
          {errorText(state)}
          <Button
            variant="ghost"
            size="icon"
            className="size-7"
            aria-label={t("close")}
            onClick={cancel}
          >
            <XIcon />
          </Button>
        </div>
      )}
      {film
        ? !busy && (
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button
                  ref={trigger}
                  size="sm"
                  className="h-8 rounded-full px-4 text-[13px]"
                  disabled={!plan.shots.length}
                >
                  {t("timeline.exportMenu")}
                  <CaretDownIcon />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-60 text-[13px]">
                <DropdownMenuItem onSelect={() => void run("film")}>
                  <VideoCameraIcon />
                  {canExportNodeFlowFilmMp4() ? "MP4" : "WebM"}
                  <span className="ml-auto text-xs text-muted-foreground">
                    {plan.exportQuality}
                  </span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {projects}
              </DropdownMenuContent>
            </DropdownMenu>
          )
        : projects}
    </div>
  );
}
