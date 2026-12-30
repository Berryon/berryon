import {
  ArrowClockwiseIcon,
  ChatCircleIcon,
  GiftIcon,
  type Icon,
  PlusIcon,
  SignInIcon,
  TextAaIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import {
  flowRegenerationBaselines,
  MAX_NODE_FLOW_FILM_COMMENTS,
  MAX_NODE_FLOW_PROMPT_LENGTH,
  NODE_FLOW_FILM_COMMENT_KINDS,
  type NodeFlowDocument,
  type NodeFlowFilmComment,
  planNodeFlowGroupExecution,
} from "@repo/shared";
import { useId, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Shimmer } from "@/components/ui/shimmer";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useBillingEnabled } from "@/lib/billing-display";
import { formatFilmCost } from "@/lib/flow-agent-film-summary";
import { filmDraftPrompt, readFilmLines } from "@/lib/node-flow-film-lines";
import {
  type FilmClipClock,
  setFilmComments,
  setFilmLine,
  setFilmLive,
} from "@/lib/node-flow-film-live";
import type { NodeFlowTimelinePlan } from "@/lib/node-flow-timeline";
import { cn } from "@/lib/utils";
import type { Commit, Shot } from "./film-editor-cut";

const KIND_ICONS: Record<NodeFlowFilmComment["kind"], Icon> = {
  chat: ChatCircleIcon,
  float: TextAaIcon,
  join: SignInIcon,
  gift: GiftIcon,
};
const FIELD = "h-8 rounded-lg bg-muted px-2 text-[13px] md:text-[13px]";

const tenth = (seconds: number) => Math.round(seconds * 10) / 10;

export type RemakeShot = (nodeId: string, approvedMicroUsd?: number) => void;

function useUndoGroup() {
  const group = useRef("");
  return {
    read: () => group.current,
    renew: () => {
      group.current = crypto.randomUUID();
    },
  };
}

export function LiveSettings({ plan, commit }: { plan: NodeFlowTimelinePlan; commit: Commit }) {
  const { t } = useTranslation("nodeFlow");
  const id = useId();
  const group = useUndoGroup();
  const { live } = plan;
  const fields = [
    { key: "host", max: 24 },
    { key: "note", max: 24 },
    { key: "viewers", max: 14 },
  ] as const;
  return (
    <div className="grid gap-3" data-film-live>
      <label htmlFor={`${id}live`} className="flex items-center justify-between gap-2">
        {t("timeline.live.title")}
        <Switch
          id={`${id}live`}
          className="data-[state=checked]:bg-foreground"
          checked={!!live?.enabled}
          onCheckedChange={(enabled) =>
            commit((doc) =>
              setFilmLive(doc, live ? { enabled } : { enabled, host: t("timeline.live.newHost") }),
            )
          }
        />
      </label>
      {live?.enabled &&
        fields.map(({ key, max }) => (
          <label
            key={key}
            htmlFor={id + key}
            className="grid grid-cols-[72px_1fr] items-center gap-2 text-muted-foreground"
          >
            {t(`timeline.live.${key}`)}
            <Input
              id={id + key}
              className={cn(FIELD, "text-foreground")}
              maxLength={max}
              value={live[key] ?? ""}
              onFocus={group.renew}
              onChange={(event) => {
                const { value } = event.target;
                commit((doc) => setFilmLive(doc, { [key]: value }), group.read());
              }}
            />
          </label>
        ))}
    </div>
  );
}

function SpokenLines({
  document,
  shot,
  commit,
  generating,
  onRemake,
}: {
  document: NodeFlowDocument;
  shot: Shot;
  commit: Commit;
  generating: boolean;
  onRemake?: RemakeShot;
}) {
  const { t } = useTranslation("nodeFlow");
  const billingEnabled = useBillingEnabled();
  const group = useUndoGroup();
  const node = document.nodes.find((item) => item.id === shot.nodeId);
  const prompt = node?.draft.prompt ?? "";
  const lines = readFilmLines(prompt);
  const changed =
    !!node &&
    JSON.stringify(readFilmLines(filmDraftPrompt(document, node)).map((line) => line.text)) !==
      JSON.stringify(shot.lines?.map((line) => line.text));
  const cost = useMemo(
    () =>
      changed
        ? (planNodeFlowGroupExecution(
            document,
            {
              id: "remake",
              title: "",
              nodeIds: [shot.nodeId],
              regenerate: flowRegenerationBaselines(document, [shot.nodeId]),
            },
            { billingEnabled },
          )?.totalMicroUsd ?? null)
        : null,
    [changed, document, shot.nodeId, billingEnabled],
  );
  return (
    <section className="grid gap-2" data-film-lines>
      <h3>{t("timeline.live.lines")}</h3>
      {lines.map(({ text }, index) => (
        <Textarea
          // biome-ignore lint/suspicious/noArrayIndexKey: a line is identified by its place in the script
          key={index}
          aria-label={t("timeline.live.line", { number: index + 1 })}
          rows={1}
          maxLength={Math.min(120, text.length + MAX_NODE_FLOW_PROMPT_LENGTH - prompt.length)}
          className="field-sizing-content min-h-9 resize-none rounded-xl bg-muted px-3 py-2 text-[13px] md:text-[13px]"
          value={text}
          onFocus={group.renew}
          onChange={(event) => {
            const { value } = event.target;
            commit((doc) => setFilmLine(doc, shot.nodeId, index, value), group.read());
          }}
        />
      ))}
      {generating ? (
        <Shimmer className="text-xs">{t("timeline.live.remaking")}</Shimmer>
      ) : (
        changed && (
          <div className="grid gap-2">
            <p className="text-xs text-muted-foreground">{t("timeline.live.changed")}</p>
            {onRemake && (
              <Button
                size="sm"
                className="rounded-full text-xs"
                data-film-remake
                onClick={() => onRemake(shot.nodeId, cost ?? undefined)}
              >
                <ArrowClockwiseIcon />
                {t("timeline.live.remake")}
                {billingEnabled && cost !== null && <span>{formatFilmCost(cost)}</span>}
              </Button>
            )}
          </div>
        )
      )}
    </section>
  );
}

function CommentEditor({
  comment,
  seconds,
  length,
  onChange,
  onMove,
  onRemove,
}: {
  comment: NodeFlowFilmComment;
  seconds: number;
  length: number;
  onChange: (patch: Partial<NodeFlowFilmComment>) => void;
  onMove: (seconds: number) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const [time, setTime] = useState<string | null>(null);
  const move = () => {
    const at = Number(time);
    if (time?.trim() && Number.isFinite(at)) onMove(Math.min(length, Math.max(0, at)));
    setTime(null);
  };
  return (
    <div className="grid gap-2 p-2 pt-0">
      <div className="flex gap-1 rounded-lg bg-background/60 p-0.5">
        {NODE_FLOW_FILM_COMMENT_KINDS.map((kind) => (
          <button
            key={kind}
            type="button"
            aria-pressed={comment.kind === kind}
            className={cn(
              "h-6 flex-1 rounded-md text-xs text-muted-foreground",
              comment.kind === kind && "bg-foreground/15 text-foreground",
            )}
            onClick={() => onChange({ kind })}
          >
            {t(`timeline.live.kinds.${kind}`)}
          </button>
        ))}
      </div>
      <div className="flex gap-1.5">
        {comment.kind !== "float" && (
          <Input
            aria-label={t("timeline.live.name")}
            placeholder={t("timeline.live.name")}
            className={cn(FIELD, "min-w-0 flex-1 bg-background/60")}
            maxLength={24}
            value={comment.name ?? ""}
            onChange={(event) => onChange({ name: event.target.value })}
          />
        )}
        <Input
          aria-label={t("timeline.live.time")}
          inputMode="decimal"
          className={cn(FIELD, "w-14 bg-background/60 text-center tabular-nums")}
          value={time ?? seconds.toFixed(1)}
          onChange={(event) => setTime(event.target.value)}
          onBlur={move}
          onKeyDown={(event) => {
            if (event.key === "Enter") move();
          }}
        />
        <Button
          size="icon"
          variant="ghost"
          className="size-8 shrink-0"
          aria-label={t("timeline.live.remove")}
          onClick={onRemove}
        >
          <TrashIcon />
        </Button>
      </div>
      <Input
        aria-label={t("timeline.live.text")}
        placeholder={t("timeline.live.text")}
        className={cn(FIELD, "bg-background/60")}
        maxLength={60}
        value={comment.text}
        onChange={(event) => onChange({ text: event.target.value })}
      />
      {comment.kind === "gift" && (
        <div className="flex gap-1.5">
          <Input
            aria-label={t("timeline.live.icon")}
            className={cn(FIELD, "w-14 bg-background/60 text-center")}
            maxLength={8}
            value={comment.icon ?? "🎁"}
            onChange={(event) => onChange({ icon: event.target.value })}
          />
          <Input
            aria-label={t("timeline.live.count")}
            type="number"
            min={1}
            max={99999}
            className={cn(FIELD, "min-w-0 flex-1 bg-background/60 tabular-nums")}
            value={comment.count ?? 1}
            onChange={(event) => {
              const count = Math.round(Number(event.target.value));
              if (count >= 1 && count <= 99_999) onChange({ count });
            }}
          />
        </div>
      )}
    </div>
  );
}

export function LiveShot({
  document,
  shot,
  commit,
  offset,
  clock,
  generating,
  onRemake,
  onSeek,
}: {
  document: NodeFlowDocument;
  shot: Shot;
  commit: Commit;
  offset: number;
  clock: FilmClipClock;
  generating: boolean;
  onRemake?: RemakeShot;
  onSeek: (secondsInClip: number) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const [open, setOpen] = useState<number | null>(null);
  const group = useUndoGroup();
  const comments = shot.comments ?? [];
  const save = (next: readonly NodeFlowFilmComment[]) =>
    commit((doc) => setFilmComments(doc, shot.nodeId, next), group.read() || undefined);
  const place = (item: NodeFlowFilmComment, rest: readonly NodeFlowFilmComment[]) => {
    const index = rest.filter(({ at }) => at <= item.at).length;
    if (save([...rest.slice(0, index), item, ...rest.slice(index)])) setOpen(index);
  };
  return (
    <div className="contents" data-film-live>
      {!!shot.lines?.length && (
        <SpokenLines
          document={document}
          shot={shot}
          commit={commit}
          generating={generating}
          onRemake={onRemake}
        />
      )}
      <section className="grid gap-2" data-film-comments>
        <div className="flex items-center justify-between">
          <h3>
            {t("timeline.live.comments")}
            <span className="ml-1.5 text-xs text-muted-foreground tabular-nums">
              {comments.length}
            </span>
          </h3>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 rounded-full px-2 text-xs"
            disabled={comments.length >= MAX_NODE_FLOW_FILM_COMMENTS}
            onClick={() => {
              group.renew();
              const at = tenth(clock.toScript(offset));
              place({ kind: "chat", at, name: t("timeline.live.newName"), text: "" }, comments);
            }}
          >
            <PlusIcon />
            {t("timeline.live.add")}
          </Button>
        </div>
        <ul className="grid gap-1">
          {comments.map((comment, index) => {
            const KindIcon = KIND_ICONS[comment.kind];
            const expanded = open === index;
            const rest = comments.filter((_, position) => position !== index);
            return (
              <li
                // biome-ignore lint/suspicious/noArrayIndexKey: comments have no id and keep their order while one is edited
                key={index}
                className={cn("rounded-xl", expanded && "bg-muted")}
              >
                <button
                  type="button"
                  aria-expanded={expanded}
                  className="flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left text-xs hover:bg-muted"
                  onClick={() => {
                    group.renew();
                    setOpen(expanded ? null : index);
                    if (!expanded) onSeek(clock.toClip(comment.at));
                  }}
                >
                  <span className="w-7 shrink-0 tabular-nums text-muted-foreground">
                    {clock.toClip(comment.at).toFixed(1)}
                  </span>
                  <KindIcon size={14} className="shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate">
                    {comment.name && <span className="text-muted-foreground">{comment.name} </span>}
                    {comment.text}
                  </span>
                </button>
                {expanded && (
                  <CommentEditor
                    comment={comment}
                    seconds={clock.toClip(comment.at)}
                    length={shot.sourceDuration}
                    onChange={(patch) =>
                      save(
                        comments.map((item, position) =>
                          position === index ? { ...item, ...patch } : item,
                        ),
                      )
                    }
                    onMove={(seconds) =>
                      place({ ...comment, at: tenth(clock.toScript(seconds)) }, rest)
                    }
                    onRemove={() => {
                      if (save(rest)) setOpen(null);
                    }}
                  />
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
