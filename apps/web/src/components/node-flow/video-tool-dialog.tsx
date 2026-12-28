import type { NodeFlowNode, NodeFlowVideoEdit, VideoToolInput } from "@repo/shared";
import { useQuery } from "@tanstack/react-query";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, quietApi, unwrap } from "@/lib/api";
import { useCostLabel } from "@/lib/billing-display";
import { submitGenerationCommand } from "@/lib/generation-command-headers";
import type { SubmitMediaEdit } from "./context";
import { useNodeFlowDialogReturnFocus } from "./dialog-return-focus";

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
  const label = useCostLabel("approval");
  const returnFocus = useNodeFlowDialogReturnFocus(true, nodeId);
  const [prompt, setPrompt] = useState("");
  const [refs, setRefs] = useState<string[]>([]);
  const [index, setIndex] = useState(tool === "extend" ? 2 : 0);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useLayoutEffect(() => () => pending.current?.abort(), []);
  const quote = useQuery({
    queryKey: ["video-tool-quote", projectId, videoUrl, tool],
    queryFn: ({ signal }) =>
      submitGenerationCommand((headers) =>
        unwrap(
          quietApi.api["ai-images"]["edit-video"].quote.$post(
            { json: { projectId, videoUrl, tool } },
            { headers, init: { signal } },
          ),
        ),
      ),
    retry: false,
    refetchOnWindowFocus: false,
    gcTime: 0,
  });
  const choices = quote.data?.choices;
  const choice = choices?.[index];
  const source = quote.data?.source;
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
      const input = choice.input;
      const inserted = await onSubmit(
        nodeId,
        t(`videoTools.${tool}`),
        {
          kind: "video-edit",
          approvedMicroUsd: choice.approvedMicroUsd,
          input:
            input.tool === "edit"
              ? { ...input, prompt: prompt.trim(), referenceImages: refs }
              : input.tool === "extend"
                ? { ...input, prompt: prompt.trim() || input.prompt }
                : input,
        },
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
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        className="max-h-[90dvh] w-[min(94vw,480px)] overflow-y-auto"
        closeLabel={t("close")}
        onCloseAutoFocus={returnFocus}
      >
        <DialogTitle>{t(`videoTools.${tool}`)}</DialogTitle>
        <DialogDescription>{t(`videoTools.${tool}Hint`)}</DialogDescription>
        {quote.isFetching ? (
          <p role="status">{t("videoTools.loading")}</p>
        ) : quote.isError ? (
          <div role="alert" className="grid gap-3 text-sm">
            <p>
              {t(
                quote.error instanceof ApiError && quote.error.code === "INVALID_VIDEO_PARAMETERS"
                  ? "videoTools.invalid"
                  : "videoTools.failed",
              )}
            </p>
            <Button onClick={() => void quote.refetch()}>{t("retry")}</Button>
          </div>
        ) : null}
        {source && (
          <div className="rounded-lg bg-muted px-3 py-2 text-sm tabular-nums">
            {source.inputWidth} × {source.inputHeight} · {Number(source.inputDuration.toFixed(3))} s
            · {source.frames} f
          </div>
        )}
        {choices?.length === 0 && (
          <p role="alert" className="text-sm">
            {t(tool === "upscale" ? "videoTools.large" : "videoTools.limits")}
          </p>
        )}
        {choice && (
          <fieldset className="grid min-w-0 gap-4 text-sm" disabled={busy || disabled}>
            {tool !== "edit" && (
              <div className="grid gap-2">
                <span>{t(tool === "extend" ? "videoTools.seconds" : "videoTools.target")}</span>
                <div className="flex flex-wrap gap-2">
                  {choices?.map(({ input }, i) => (
                    <Button
                      key={input.resolution + ("seconds" in input ? input.seconds : "")}
                      size="sm"
                      variant={index === i ? "default" : "outline"}
                      aria-pressed={index === i}
                      onClick={() => setIndex(i)}
                    >
                      {input.tool === "extend"
                        ? `${input.seconds} s`
                        : input.tool === "upscale"
                          ? `${input.inputWidth * input.factor} × ${input.inputHeight * input.factor}`
                          : null}
                    </Button>
                  ))}
                </div>
              </div>
            )}
            {tool !== "upscale" && (
              <label htmlFor={promptId} className="grid gap-2">
                {t(tool === "edit" ? "videoTools.editPrompt" : "videoTools.extendPrompt")}
                <Textarea
                  id={promptId}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  maxLength={4000}
                />
              </label>
            )}
            {tool === "edit" && images.size > 0 && (
              <div className="grid gap-2">
                {t("videoTools.references")}
                <div className="flex max-h-36 flex-wrap gap-2 overflow-auto p-1">
                  {[...images].map(([url, title], i) => {
                    const selected = refs.includes(url);
                    return (
                      <Button
                        className="relative size-16 overflow-hidden p-0"
                        key={url}
                        variant="outline"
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
                          <span className="absolute inset-0 grid place-items-center bg-black/60 text-white">
                            {refs.indexOf(url) + 1}
                          </span>
                        )}
                      </Button>
                    );
                  })}
                </div>
              </div>
            )}
            {failed && <p role="alert">{t("runFailed")}</p>}
            <Button disabled={!ready} onClick={() => void submit()}>
              <span>{t("videoTools.create")}</span>
              <span aria-live="polite">{label(choice.approvedMicroUsd)}</span>
            </Button>
          </fieldset>
        )}
      </DialogContent>
    </Dialog>
  );
}
