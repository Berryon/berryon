import { FileTextIcon, PlusIcon } from "@phosphor-icons/react";
import {
  FLOW_SHOT_RATIOS,
  FLOW_SHOTS_MICRO_USD,
  getImageModelConfig,
  getVideoModelConfig,
  type ImageModelConfig,
  isAvailableVideoModel,
  MAX_FLOW_SCRIPT_LENGTH,
  MAX_FLOW_SHOTS,
  type NodeFlowDocument,
  type NodeFlowImageDraft,
  type NodeFlowNode,
  type NodeFlowShotTable,
  planNodeFlowGroupExecution,
  type VideoModelConfig,
} from "@repo/shared";
import { type ReactNode, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { PillGroup } from "@/components/canvas/settings-panel";
import { useConfirm } from "@/components/common/dialogs";
import { AddApiKeyButton } from "@/components/settings/add-api-key-button";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Shimmer } from "@/components/ui/shimmer";
import { useBillingEnabled } from "@/lib/billing-display";
import { formatFilmCost } from "@/lib/flow-agent-film-summary";
import { NODE_FLOW_IMAGE_MODELS } from "@/lib/node-flow-image-models";
import { canAnimateShots, quoteShotTable, quoteShotVideoModel } from "@/lib/node-flow-shot-cost";
import {
  addCast,
  addShot,
  groupShotStage,
  moveShot,
  nextShotStage,
  pendingShotNodes,
  placeShotTable,
  readShotTable,
  removeCast,
  removeShot,
  SHOT_TABLE_VIDEO_MODEL,
  type ShotFormat,
  type ShotPatch,
  type ShotTableView,
  type ShotView,
  setShotFormat,
  unvoicedShots,
  updateCast,
  updateShot,
} from "@/lib/node-flow-shots";
import { useAvailableVideoModels } from "@/lib/video-model-catalog";
import type { NodeFlowEditor } from "@/pages/node-flow/use-node-flow-editor";
import { NEW_SHOT_TABLE, type ShotTableController } from "@/pages/node-flow/use-shot-table";
import { ComposerSettings, SettingsSection } from "./composer-settings";
import { useNodeFlowDialogReturnFocus } from "./dialog-return-focus";
import { NodeFlowModelPicker } from "./model-picker";
import { type CanvasPicture, ShotCastStrip } from "./shot-table-cast";
import { ShotRows } from "./shot-table-rows";

export interface ShotTableDialogProps {
  controller: ShotTableController;
  document: NodeFlowDocument;
  editor: Pick<NodeFlowEditor, "commit" | "getNewNodeDraft" | "getImageModelDraft">;
  locked: boolean;
  busyNodeIds?: ReadonlySet<string>;
  onRunNode: (nodeId: string, approvedMicroUsd?: number) => void;
  onReveal: (nodeIds: string[]) => void;
  onGenerate: (groupId: string) => void;
  voicesReady: boolean;
  onVoices: (lines: { nodeId: string; text: string }[]) => boolean;
  onOpenFilm: () => void;
}

export function ShotTableDialog(props: ShotTableDialogProps) {
  const { openId } = props.controller;
  if (!openId) return null;
  if (openId !== NEW_SHOT_TABLE && !props.document.nodes.some((node) => node.id === openId))
    return null;
  return <OpenShotTable key={openId} {...props} tableId={openId} />;
}

function useLengthLabel() {
  const { t } = useTranslation("nodeFlow");
  return (total: number) =>
    total < 60
      ? t("shots.seconds", { seconds: total })
      : t("shots.minutes", { minutes: Math.floor(total / 60), seconds: total % 60 });
}

function defaultFormat(editor: ShotTableDialogProps["editor"]): ShotFormat {
  const drafts: Pick<NodeFlowNode["draft"], "image" | "video"> = {
    ...editor.getNewNodeDraft("image"),
    ...editor.getNewNodeDraft("video"),
  };
  const image = drafts.image?.model;
  const preferred = drafts.video?.model ?? SHOT_TABLE_VIDEO_MODEL;
  return {
    aspectRatio: "16:9",
    ...(image && { imageModel: image }),
    ...(isAvailableVideoModel(preferred) && { videoModel: preferred }),
  };
}

function OpenShotTable({ tableId, ...props }: ShotTableDialogProps & { tableId: string }) {
  const { t } = useTranslation("nodeFlow");
  const { controller, document, editor, locked, busyNodeIds } = props;
  const node = document.nodes.find((item) => item.id === tableId);
  const view = readShotTable(document, tableId, busyNodeIds);
  const working = controller.working.has(tableId);
  const [scriptOpen, setScriptOpen] = useState(false);
  const [script, setScript] = useState(node?.text ?? "");
  const [draftFormat, setDraftFormat] = useState<ShotFormat>(() => defaultFormat(editor));
  const returnFocus = useNodeFlowDialogReturnFocus(true, tableId);
  const lengthLabel = useLengthLabel();
  const showScript = !view || scriptOpen;
  return (
    <Dialog open onOpenChange={(open) => !open && controller.close()}>
      <DialogContent
        className="flex h-[min(90dvh,860px)] w-[min(calc(100vw-24px),1180px)] max-w-none flex-col gap-0 overflow-hidden p-0 outline-hidden"
        closeLabel={t("close")}
        aria-describedby={undefined}
        style={{ zIndex: 320 }}
        data-shot-table={showScript ? "script" : "table"}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          const dialog = event.currentTarget as HTMLElement;
          (dialog.querySelector<HTMLElement>("[data-shot-script]") ?? dialog).focus({
            preventScroll: true,
          });
        }}
        onEscapeKeyDown={(event) => {
          if (!(event.target instanceof HTMLTextAreaElement)) return;
          if (event.target.closest("[data-shot-row]")) {
            event.preventDefault();
            event.target.blur();
          }
        }}
        onCloseAutoFocus={returnFocus}
      >
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border/80 pr-14 pl-4">
          <DialogTitle className="text-sm font-semibold">{t("shots.title")}</DialogTitle>
          {view && (
            <span className="truncate text-[13px] text-muted-foreground tabular-nums">
              {t("shots.summary", {
                count: view.shots.length,
                length: lengthLabel(view.seconds),
              })}
            </span>
          )}
          <span className="flex-1" />
          {view && (
            <Button
              type="button"
              variant={scriptOpen ? "secondary" : "ghost"}
              size="sm"
              aria-pressed={scriptOpen}
              className="h-8 rounded-full px-3 text-[13px]"
              disabled={working}
              onClick={() => setScriptOpen(!scriptOpen)}
            >
              <FileTextIcon />
              {t("shots.script")}
            </Button>
          )}
        </header>
        {showScript ? (
          <ScriptView
            {...props}
            tableId={tableId}
            view={view}
            working={working}
            locked={locked}
            script={script}
            onScript={setScript}
            format={view?.table ?? draftFormat}
            onFormat={(patch) => setDraftFormat((current) => ({ ...current, ...patch }))}
            onStarted={() => setScriptOpen(false)}
          />
        ) : (
          <TableView {...props} tableId={tableId} view={view} working={working} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function Footer({ children }: { children: ReactNode }) {
  return (
    <footer className="flex min-h-16 shrink-0 flex-wrap items-center gap-2 border-t border-border/80 px-4 py-3">
      {children}
    </footer>
  );
}

function ScriptView({
  controller,
  tableId,
  view,
  working,
  locked,
  script,
  onScript,
  format,
  onFormat,
  onStarted,
}: ShotTableDialogProps & {
  tableId: string;
  view: ShotTableView | null;
  working: boolean;
  script: string;
  onScript: (script: string) => void;
  format: ShotFormat;
  onFormat: (patch: Partial<ShotFormat>) => void;
  onStarted: () => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const billed = useBillingEnabled();
  const confirm = useConfirm();
  const error = controller.errors[tableId];
  const tooLong = script.length > MAX_FLOW_SCRIPT_LENGTH;
  const start = async () => {
    if (view?.shots.some((shot) => shot.scene || shot.line)) {
      const replace = await confirm({
        title: t("shots.replaceTitle"),
        description: t("shots.replaceHint", { count: view.shots.length }),
        confirmText: t("shots.replace"),
      });
      if (!replace) return;
    }
    const { aspectRatio, imageModel, videoModel } = format;
    onStarted();
    await controller.breakDown(tableId, script, { aspectRatio, imageModel, videoModel });
  };
  return (
    <>
      <textarea
        data-shot-script
        value={script}
        readOnly={working || locked}
        aria-label={t("shots.script")}
        placeholder={t("shots.scriptPlaceholder")}
        className="min-h-0 w-full flex-1 resize-none overflow-y-auto overscroll-contain bg-transparent px-4 py-4 text-sm leading-7 text-foreground outline-hidden placeholder:text-muted-foreground read-only:text-muted-foreground md:px-6"
        onChange={(event) => onScript(event.target.value)}
      />
      {(error || tooLong) && (
        <div
          role="alert"
          className="flex shrink-0 flex-wrap items-center gap-2 px-4 pb-3 text-[13px] text-destructive md:px-6"
        >
          <span className="min-w-0 flex-1">
            {tooLong
              ? t("shots.tooLong", { count: MAX_FLOW_SCRIPT_LENGTH })
              : error?.missingKey
                ? t("textAi.missingKeyCallout")
                : error?.authFailed
                  ? t("textAi.authFailedCallout")
                  : error?.message}
          </span>
          {!tooLong && (error?.need || error?.missingKey) && (
            <AddApiKeyButton need={error.need ?? undefined} className="h-7" />
          )}
        </div>
      )}
      <Footer>
        {!view && (
          <FormatSetting
            value={format.aspectRatio}
            disabled={working || locked}
            onChange={(aspectRatio) => onFormat({ aspectRatio })}
          />
        )}
        <span className="flex-1" />
        {working ? (
          <Shimmer role="status" className="text-[13px] text-muted-foreground">
            {t("shots.working")}
          </Shimmer>
        ) : (
          !view && (
            <Button
              type="button"
              variant="ghost"
              className="h-9 rounded-full px-4 text-[13px]"
              disabled={locked || tooLong}
              onClick={() => controller.startEmpty(tableId, script, format)}
            >
              {t("shots.startEmpty")}
            </Button>
          )
        )}
        <PrimaryButton
          label={t(view ? "shots.breakDownAgain" : "shots.breakDown")}
          price={billed ? formatFilmCost(FLOW_SHOTS_MICRO_USD) : null}
          busy={working}
          disabled={locked || tooLong || !script.trim()}
          onClick={() => void start()}
        />
      </Footer>
    </>
  );
}

function PrimaryButton({
  label,
  price,
  busy = false,
  disabled,
  onClick,
}: {
  label: string;
  price?: string | null;
  busy?: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      data-shot-primary
      className="h-9 gap-2 rounded-full px-4 text-[13px] font-semibold max-sm:flex-1"
      disabled={disabled || busy}
      aria-busy={busy}
      onClick={onClick}
    >
      {label}
      {price && <span className="font-medium tabular-nums">{price}</span>}
    </Button>
  );
}

function FormatSetting({
  value,
  disabled,
  onChange,
}: {
  value: NodeFlowShotTable["aspectRatio"];
  disabled: boolean;
  onChange: (value: NodeFlowShotTable["aspectRatio"]) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  return (
    <ComposerSettings label={t("shots.format")} summary={value} disabled={disabled}>
      <SettingsSection label={t("shots.format")}>
        <PillGroup options={FLOW_SHOT_RATIOS} value={value} onChange={onChange} />
      </SettingsSection>
    </ComposerSettings>
  );
}

function TableView({
  controller,
  document,
  editor,
  locked,
  tableId,
  view,
  working,
  onReveal,
  onGenerate,
  onVoices,
  onOpenFilm,
  onRunNode,
  voicesReady,
}: ShotTableDialogProps & { tableId: string; view: ShotTableView; working: boolean }) {
  const { t } = useTranslation("nodeFlow");
  const billed = useBillingEnabled();
  const { titles } = controller;
  const disabled = locked || working;
  const { table, cast, shots, missing, generating } = view;
  const settled = !disabled && !generating;
  const videoModels = useAvailableVideoModels();
  const videoModel = readVideoModel(table.videoModel);
  const imageModel = getImageModelConfig(
    (table.imageModel ?? NODE_FLOW_IMAGE_MODELS[0]?.id) as NodeFlowImageDraft["model"],
  );
  const edit = (update: (current: NodeFlowDocument) => NodeFlowDocument) => {
    if (disabled) return false;
    let same = false;
    const saved = editor.commit((current) => {
      const next = update(current);
      same = next === current;
      return next;
    });
    if (!saved && !same) toast.error(t("saveConflict"));
    return saved;
  };
  const stage = nextShotStage(document, view);
  const newDraft = editor.getNewNodeDraft;
  const estimate = useMemo(
    () =>
      billed && stage === "place" ? quoteShotTable(document, tableId, { titles, newDraft }) : null,
    [billed, stage, document, tableId, titles, newDraft],
  );
  const pictures = useMemo(
    (): CanvasPicture[] =>
      document.nodes.flatMap((node) =>
        node.type === "image" && node.media
          ? [{ nodeId: node.id, title: node.title, url: node.media.url }]
          : [],
      ),
    [document.nodes],
  );
  const media = stage === "image" || stage === "video" ? stage : null;
  const pending = media ? pendingShotNodes(view, media) : [];
  const stageCost =
    billed && pending.length > 0
      ? planNodeFlowGroupExecution(
          document,
          { id: "shots", title: "", nodeIds: pending },
          { billingEnabled: true },
        )?.totalMicroUsd
      : null;
  const place = () => {
    let nodeIds: string[] = [];
    let failure: "full" | "nothing" | undefined;
    const saved = edit((current) => {
      const result = placeShotTable(current, tableId, { titles, newDraft });
      if ("error" in result) {
        failure = result.error;
        return current;
      }
      nodeIds = result.nodeIds;
      return result.document;
    });
    if (failure === "full") toast.error(t("shots.full"));
    if (!saved || nodeIds.length === 0) return;
    controller.close();
    onReveal(nodeIds);
  };
  const advance = () => {
    if (stage === "place") return place();
    if (stage === "voice") {
      if (onVoices(unvoicedShots(document, view))) controller.close();
      return;
    }
    if (stage === "film") {
      controller.close();
      return onOpenFilm();
    }
    const [only, ...more] = pending;
    if (only && more.length === 0) {
      controller.close();
      return onRunNode(only, stageCost ?? undefined);
    }
    const title = stage === "image" ? titles.imageGroup : titles.videoGroup;
    let { groupId } = groupShotStage(document, view, stage, title);
    if (groupId && !document.groups?.some((group) => group.id === groupId))
      edit((current) => {
        const made = groupShotStage(current, view, stage, title);
        groupId = made.groupId;
        return made.document;
      });
    controller.close();
    if (groupId) return onGenerate(groupId);
    toast.info(t("shots.grouped"));
  };
  const placedCount = shots.filter((shot) => shot.imageNodeId || shot.videoNodeId).length;
  const primary = {
    place: placedCount > 0 ? t("shots.placeMore", { count: missing }) : t("shots.place"),
    image: t("shots.makeImages"),
    video: t("shots.makeVideos"),
    voice: t("shots.makeVoices"),
    film: t("shots.openFilm"),
  }[stage];
  return (
    <>
      <div
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-4 md:px-4"
        aria-busy={working}
      >
        <div className="py-3">
          <ShotCastStrip
            cast={cast}
            pictures={pictures}
            disabled={!settled}
            onAdd={() =>
              edit((current) =>
                addCast(current, tableId, t("shots.newCast", { number: cast.length + 1 })),
              )
            }
            onChange={(castId, patch) =>
              edit((current) => updateCast(current, tableId, castId, patch, titles))
            }
            onRemove={(castId) => edit((current) => removeCast(current, tableId, castId, titles))}
          />
        </div>
        <ShotRows
          shots={shots}
          cast={cast}
          durations={videoModel?.supportedDurations ?? []}
          portrait={table.aspectRatio === "9:16"}
          disabled={disabled}
          onChange={(shotId, patch) => {
            const shot = shots.find((item) => item.id === shotId);
            if (!shot || changesLockedField(shot, patch)) return toast.info(t("shots.running"));
            edit((current) => updateShot(current, tableId, shotId, patch, titles));
          }}
          onInsert={(index) => edit((current) => addShot(current, tableId, index, titles))}
          onMove={(from, to) => edit((current) => moveShot(current, tableId, from, to, titles))}
          onRemove={(shotId) => edit((current) => removeShot(current, tableId, shotId, titles))}
          onLocate={(nodeId) => {
            controller.close();
            onReveal([nodeId]);
          }}
        />
        {shots.length < MAX_FLOW_SHOTS && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="mt-2 h-9 rounded-full px-3 text-[13px] text-muted-foreground"
            disabled={disabled}
            onClick={() => edit((current) => addShot(current, tableId, shots.length, titles))}
          >
            <PlusIcon />
            {t("shots.add")}
          </Button>
        )}
      </div>
      <Footer>
        <FormatSetting
          value={table.aspectRatio}
          disabled={!settled}
          onChange={(aspectRatio) =>
            edit((current) => setShotFormat(current, tableId, { aspectRatio }, titles))
          }
        />
        <NodeFlowModelPicker<ImageModelConfig>
          kind="image"
          current={imageModel}
          models={NODE_FLOW_IMAGE_MODELS}
          disabled={!settled}
          quoteMicroUsd={() => null}
          onChange={(model) =>
            edit((current) => setShotFormat(current, tableId, { imageModel: model.id }, titles))
          }
        />
        {videoModel && (
          <NodeFlowModelPicker<VideoModelConfig>
            kind="video"
            current={videoModel}
            models={videoModels.filter((model) => canAnimateShots(model, table.aspectRatio))}
            disabled={!settled}
            quoteMicroUsd={(model) => quoteShotVideoModel(model, table.aspectRatio)}
            onChange={(model) =>
              edit((current) => setShotFormat(current, tableId, { videoModel: model.id }, titles))
            }
          />
        )}
        <span className="flex-1" />
        {working || generating ? (
          <Shimmer role="status" className="text-[13px] text-muted-foreground">
            {t(working ? "shots.working" : "shots.running")}
          </Shimmer>
        ) : (
          estimate !== null && (
            <span className="text-[13px] text-muted-foreground tabular-nums">
              {t("shots.estimate", { cost: formatFilmCost(estimate) })}
            </span>
          )
        )}
        <PrimaryButton
          label={primary}
          price={stageCost ? formatFilmCost(stageCost) : null}
          disabled={!settled || (stage === "voice" && !voicesReady)}
          onClick={advance}
        />
      </Footer>
    </>
  );
}

function changesLockedField(shot: ShotView, patch: ShotPatch): boolean {
  if (shot.sceneLocked && (patch.scene !== undefined || patch.castIds)) return true;
  const clip = [patch.motion, patch.line, patch.speaker, patch.seconds];
  return shot.videoLocked && clip.some((value) => value !== undefined);
}

function readVideoModel(id: string | undefined): VideoModelConfig | undefined {
  const known = id && isAvailableVideoModel(id) ? id : SHOT_TABLE_VIDEO_MODEL;
  return getVideoModelConfig(known);
}
