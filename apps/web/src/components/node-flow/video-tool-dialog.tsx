import type { NodeFlowNode, NodeFlowVideoEdit, VideoToolInput } from "@repo/shared";
import { useQuery } from "@tanstack/react-query";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";
import { Shimmer } from "@/components/ui/shimmer";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api";
import { useBillingEnabled, useCostLabel } from "@/lib/billing-display";
import { buildVideoEdit, quoteVideoTool } from "@/lib/node-flow-media-requests";
import type { SubmitMediaEdit } from "./context";
import { MediaToolDialog, ToolChoices, ToolField, toolTextareaClass } from "./media-tool-dialog";
import { ToolVideoPreview } from "./tool-video-preview";

export function VideoToolDialog({
  nodeId,
  videoUrl,
  projectId,
  tool,
  nodes,
  disabled,
  onSubmit,
  onClose,
}: {
  nodeId: string;
  videoUrl: string;
  projectId: string;
  tool: VideoToolInput["tool"];
  nodes: NodeFlowNode[];
  disabled: boolean;
  onSubmit: SubmitMediaEdit<NodeFlowVideoEdit>;
  onClose: () => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const promptId = useId();
  const label = useCostLabel();
  const billingEnabled = useBillingEnabled();
  const [prompt, setPrompt] = useState("");
  const [refs, setRefs] = useState<string[]>([]);
  const [index, setIndex] = useState(tool === "extend" ? 2 : 0);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useLayoutEffect(() => () => pending.current?.abort(), []);
  const quote = useQuery({
    queryKey: ["video-tool-quote", projectId, videoUrl, tool],
    queryFn: ({ signal }) => quoteVideoTool(projectId, videoUrl, tool, signal),
    retry: false,
    refetchOnWindowFocus: false,
    gcTime: 0,
  });
  const choices = quote.data?.choices;
  const clip = nodes.find((node) => node.id === nodeId)?.media;
  const choice = choices?.[index];
  const images = new Map(
    nodes.flatMap((n) => (n.type === "image" && n.media ? [[n.media.url, n.title] as const] : [])),
  );
  const ready =
    choice &&
    !disabled &&
    !quote.isFetching &&
    !quote.isError &&
    (tool !== "edit" || prompt.trim().length > 0);
  async function submit() {
    if (!ready || !choice || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setFailed(false);
    try {
      const inserted = await onSubmit(
        nodeId,
        t(`videoTools.${tool}`),
        buildVideoEdit(choice, prompt, refs),
        controller.signal,
      );
      if (inserted && !controller.signal.aborted) onClose();
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  const quoteError =
    quote.error instanceof ApiError && quote.error.code === "INVALID_VIDEO_PARAMETERS"
      ? "videoTools.invalid"
      : "videoTools.failed";
  const unsupported = choices?.length === 0;
  let error: string | null = null;
  if (quote.isError) error = t(quoteError);
  else if (unsupported) error = t(tool === "upscale" ? "videoTools.large" : "videoTools.limits");
  else if (failed) error = t("runFailed");
  return (
    <MediaToolDialog
      nodeId={nodeId}
      title={t(`videoTools.${tool}`)}
      busy={busy}
      onClose={onClose}
      error={error}
      errorAction={
        quote.isError ? { label: t("retry"), onSelect: () => void quote.refetch() } : null
      }
      submit={
        quote.isError || unsupported
          ? null
          : {
              label: t("videoTools.create"),
              price: billingEnabled && choice ? label(choice.approvedMicroUsd) : null,
              disabled: !ready,
              onSubmit: () => void submit(),
            }
      }
      preview={
        <ToolVideoPreview
          src={videoUrl}
          label={t(`videoTools.${tool}`)}
          width={clip?.width ?? quote.data?.source.inputWidth}
          height={clip?.height ?? quote.data?.source.inputHeight}
          durationHint={clip?.duration}
        />
      }
    >
      {quote.isFetching && (
        <Shimmer role="status" className="text-xs">
          {t("videoTools.loading")}
        </Shimmer>
      )}
      {!quote.isError && !unsupported && (
        <p className="text-xs leading-relaxed text-muted-foreground">
          {t(`videoTools.${tool}Hint`)}
        </p>
      )}
      {choice && (
        <fieldset className="grid min-w-0 gap-5" disabled={busy || disabled}>
          {tool !== "edit" && (
            <ToolField label={t(tool === "extend" ? "videoTools.seconds" : "videoTools.target")}>
              <ToolChoices
                max={tool === "extend" ? 5 : 2}
                value={index}
                onChange={setIndex}
                options={(choices ?? []).map(({ input }, value) => ({
                  value,
                  label:
                    input.tool === "extend"
                      ? `${input.seconds}s`
                      : input.tool === "upscale"
                        ? `${input.inputWidth * input.factor} × ${input.inputHeight * input.factor}`
                        : "",
                }))}
              />
            </ToolField>
          )}
          {tool !== "upscale" && (
            <ToolField label={t("aiEdit.prompt")} htmlFor={promptId}>
              <Textarea
                id={promptId}
                className={toolTextareaClass}
                placeholder={t(
                  tool === "edit" ? "videoTools.editPrompt" : "videoTools.extendPrompt",
                )}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                maxLength={4000}
              />
            </ToolField>
          )}
          {tool === "edit" && images.size > 0 && (
            <ToolField label={t("videoTools.references")} aside={`${refs.length}/5`}>
              <div className="flex max-h-36 flex-wrap gap-2 overflow-y-auto p-0.5">
                {[...images].map(([url, title], i) => {
                  const selected = refs.includes(url);
                  return (
                    <button
                      type="button"
                      className="relative size-12 overflow-hidden rounded-[7px] bg-accent outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"
                      key={url}
                      aria-label={title || String(i + 1)}
                      aria-pressed={selected}
                      disabled={!selected && refs.length >= 5}
                      onClick={() =>
                        setRefs(selected ? refs.filter((v) => v !== url) : [...refs, url])
                      }
                    >
                      <CdnImage
                        src={url}
                        alt=""
                        loading="lazy"
                        className="size-full object-cover"
                      />
                      {selected && (
                        <span className="absolute inset-0 grid place-items-center bg-background/60 text-xs font-medium text-foreground">
                          {refs.indexOf(url) + 1}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </ToolField>
          )}
        </fieldset>
      )}
    </MediaToolDialog>
  );
}
