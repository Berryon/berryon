import {
  ArrowLeft,
  ArrowUp,
  At,
  CaretDown,
  ChatCircle,
  Check,
  Paperclip,
  PencilSimple,
  Sparkle,
  Stop,
  Trash,
  X,
} from "@phosphor-icons/react";
import { type ComponentProps, useEffect, useReducer, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Shimmer } from "@/components/ui/shimmer";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  type AppendScenario,
  appendLabReducer,
  createAppendLabState,
  hasDraft,
  isLabWorking,
  type LabMessage,
} from "./agent-append-lab-state";

const scenarios: AppendScenario[] = ["working", "queued", "paused"];
const languages = [
  { code: "en", label: "appendLab.languageEn" },
  { code: "zh-CN", label: "appendLab.languageZh" },
] as const;

function IconButton({
  label,
  children,
  ...props
}: ComponentProps<typeof Button> & { label: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-7 shrink-0 rounded-full text-muted-foreground"
          aria-label={label}
          title={label}
          {...props}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top">{label}</TooltipContent>
    </Tooltip>
  );
}

export function AgentAppendLab({ initialScenario }: { initialScenario: AppendScenario }) {
  const { t, i18n } = useTranslation("canvas");
  const [state, dispatch] = useReducer(appendLabReducer, initialScenario, (scenario) =>
    createAppendLabState(scenario, [
      t("appendLab.examples.initial"),
      t("appendLab.examples.first"),
      t("appendLab.examples.second"),
    ]),
  );
  const [editing, setEditing] = useState<{ id: number; text: string } | null>(null);
  const [expanded, setExpanded] = useState(false);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const editInputRef = useRef<HTMLInputElement>(null);
  const editButtons = useRef(new Map<number, HTMLButtonElement>());
  const working = isLabWorking(state);
  const canSend = hasDraft(state.draft);
  const run = state.runs.at(-1);
  const pending = run?.pendingSteers.length ?? 0;
  const unapplied = state.runs
    .filter((item) => item.status !== "working")
    .flatMap((item) => item.pendingSteers);
  const editId = editing?.id;
  useEffect(() => {
    if (editId !== undefined) editInputRef.current?.focus();
  }, [editId]);
  useEffect(() => {
    if (state.queue.length < 2) setExpanded(false);
    if (editId !== undefined && !state.queue.some((item) => item.id === editId)) setEditing(null);
  }, [state.queue, editId]);

  function focusComposer() {
    requestAnimationFrame(() => composerRef.current?.focus());
  }
  function focusRow(id?: number) {
    requestAnimationFrame(() =>
      (id === undefined
        ? composerRef.current
        : (editButtons.current.get(id) ?? composerRef.current)
      )?.focus(),
    );
  }
  function focusAfterRemoval(id: number) {
    const index = state.queue.findIndex((item) => item.id === id);
    focusRow(state.queue[index + 1]?.id ?? state.queue[index - 1]?.id);
  }
  function saveEdit() {
    if (!editing) return;
    const action = { type: "edit", id: editing.id, text: editing.text } as const;
    const result = appendLabReducer(state, action);
    dispatch(action);
    if (result.notice === "edited") {
      setEditing(null);
      focusRow(editing.id);
    }
  }
  function submit() {
    dispatch({ type: "submit" });
    focusComposer();
  }

  function attachmentSummary(message: LabMessage) {
    return [
      message.reference && t("appendLab.reference"),
      message.image && t("appendLab.upload"),
      message.skill && t("appendLab.skill"),
    ]
      .filter(Boolean)
      .join(" · ");
  }

  let placeholder = "appendLab.placeholderIdle";
  if (state.pause) placeholder = "appendLab.placeholderPaused";
  if (working) placeholder = "appendLab.placeholderWorking";
  if (working && state.queue.length && !canSend) placeholder = "appendLab.placeholderSteerAll";
  let phase = "appendLab.idle";
  if (run) phase = `appendLab.run.${run.status}`;
  if (working) phase = "appendLab.working";
  if (working && run?.followups.length) phase = "appendLab.steerApplied";
  if (working && pending) phase = "appendLab.steerPending";

  function row(item: LabMessage, single: boolean) {
    const isEditing = editing?.id === item.id;
    return (
      <li
        key={item.id}
        className="flex h-9 items-center gap-2 px-3 py-1 [&+li]:border-t [&+li]:border-border/60"
      >
        {single && (
          <ChatCircle size={15} className="shrink-0 text-muted-foreground" aria-hidden="true" />
        )}
        {isEditing ? (
          <Input
            ref={editInputRef}
            value={editing.text}
            aria-label={t("appendLab.editLabel")}
            className="h-7 min-w-0 flex-1 rounded-md bg-background px-2 py-0 text-xs focus-visible:ring-1 focus-visible:ring-offset-0"
            onChange={(event) => setEditing({ id: item.id, text: event.target.value })}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                setEditing(null);
                focusRow(item.id);
              }
              if (
                event.key === "Enter" &&
                !event.nativeEvent.isComposing &&
                event.nativeEvent.keyCode !== 229 &&
                !event.repeat
              ) {
                event.preventDefault();
                saveEdit();
              }
            }}
          />
        ) : (
          <span className="min-w-0 flex-1 truncate text-xs" title={item.text}>
            {item.text || attachmentSummary(item)}
          </span>
        )}
        {!isEditing && (
          <span className="flex shrink-0 items-center gap-1 text-muted-foreground">
            {item.reference && <At size={12} aria-label={t("appendLab.reference")} />}
            {item.image && <Paperclip size={12} aria-label={t("appendLab.upload")} />}
            {item.skill && <Sparkle size={12} aria-label={t("appendLab.skill")} />}
          </span>
        )}
        <div className="flex shrink-0 items-center gap-1">
          {isEditing ? (
            <>
              <IconButton
                label={t("appendLab.save")}
                disabled={!editing.text.trim()}
                onClick={saveEdit}
              >
                <Check size={14} />
              </IconButton>
              <IconButton
                label={t("appendLab.cancelEdit")}
                onClick={() => {
                  setEditing(null);
                  focusRow(item.id);
                }}
              >
                <X size={14} />
              </IconButton>
            </>
          ) : (
            <>
              <IconButton
                ref={(element) => {
                  if (element) editButtons.current.set(item.id, element);
                  else editButtons.current.delete(item.id);
                }}
                label={t("appendLab.edit")}
                onClick={() => setEditing({ id: item.id, text: item.text })}
              >
                <PencilSimple size={14} />
              </IconButton>
              <IconButton
                label={t("appendLab.delete")}
                onClick={() => {
                  dispatch({ type: "delete", id: item.id });
                  focusAfterRemoval(item.id);
                }}
              >
                <Trash size={14} />
              </IconButton>
              <IconButton
                label={t("appendLab.steer")}
                title={t(working ? "appendLab.steer" : "appendLab.steerUnavailable")}
                disabled={!working}
                onClick={() => {
                  dispatch({ type: "steer", source: "item", id: item.id });
                  focusAfterRemoval(item.id);
                }}
              >
                <ArrowUp size={15} />
              </IconButton>
            </>
          )}
        </div>
      </li>
    );
  }

  return (
    <TooltipProvider delayDuration={400}>
      <main className="min-h-screen bg-background px-4 py-5 text-foreground sm:px-8">
        <div className="mx-auto max-w-4xl">
          <header className="border-b border-border/70 pb-4">
            <div className="mb-3 flex items-center justify-between gap-3">
              <a
                href="/dev/agent-panel-lab"
                className="inline-flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground"
              >
                <ArrowLeft size={13} aria-hidden="true" />
                {t("appendLab.back")}
              </a>
              <span className="text-xs text-muted-foreground">{t("appendLab.title")}</span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <nav className="flex gap-1" aria-label={t("appendLab.scenarioLabel")}>
                {scenarios.map((scenario) => (
                  <Button
                    key={scenario}
                    asChild
                    size="sm"
                    variant={scenario === initialScenario ? "secondary" : "ghost"}
                    className="h-7 px-2 text-xs"
                  >
                    <a
                      href={`?scenario=append-${scenario}`}
                      aria-current={scenario === initialScenario ? "page" : undefined}
                    >
                      {t(`appendLab.scenarios.${scenario}`)}
                    </a>
                  </Button>
                ))}
              </nav>
              <div className="flex items-center gap-1">
                {languages.map((language) => (
                  <Button
                    key={language.code}
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs aria-pressed:bg-muted"
                    aria-pressed={i18n.resolvedLanguage === language.code}
                    onClick={() => void i18n.changeLanguage(language.code)}
                  >
                    {t(language.label)}
                  </Button>
                ))}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button size="sm" variant="outline" className="ml-1 h-7 gap-1 px-2 text-xs">
                      {t("appendLab.simulate")}
                      <CaretDown size={11} />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      disabled={!working || !pending}
                      onSelect={() => dispatch({ type: "nextStep" })}
                    >
                      {t("appendLab.nextStep")}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      disabled={!working || pending > 0}
                      onSelect={() => dispatch({ type: "end", status: "completed" })}
                    >
                      {t(pending ? "appendLab.completeNeedsStep" : "appendLab.complete")}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      disabled={!working}
                      onSelect={() => dispatch({ type: "end", status: "failed" })}
                    >
                      {t("appendLab.fail")}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      disabled={!working}
                      onSelect={() => dispatch({ type: "end", status: "limit" })}
                    >
                      {t("appendLab.limit")}
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => dispatch({ type: "reload" })}>
                      {t("appendLab.reload")}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      disabled={!state.queue.length}
                      onSelect={() => {
                        setEditing(null);
                        dispatch({ type: "clear" });
                      }}
                    >
                      {t("appendLab.clear")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
            <p className="mt-3 text-[11px] text-muted-foreground">{t("appendLab.simulation")}</p>
          </header>

          <section
            aria-label={t("appendLab.panelTitle")}
            className="mx-auto mt-24 w-full max-w-[620px] sm:mt-36"
          >
            <div className="mb-5 flex min-h-6 items-center gap-2 px-3 text-xs text-muted-foreground">
              <Sparkle size={16} aria-hidden="true" />
              <Shimmer active={working && !pending}>{t(phase)}</Shimmer>
            </div>
            {unapplied.length > 0 && (
              <ul className="mb-3 space-y-1 px-3 text-xs text-muted-foreground">
                {unapplied.map((message) => (
                  <li key={message.id}>
                    {t("appendLab.unapplied", {
                      text: [message.text, attachmentSummary(message)].filter(Boolean).join(" · "),
                    })}
                  </li>
                ))}
              </ul>
            )}
            {state.queue.length > 0 && (
              <div className="mx-3 -mb-[3px] overflow-hidden rounded-t-xl border border-b-0 border-border bg-muted/60 pb-[3px]">
                {state.pause && (
                  <div className="flex h-8 items-center justify-between gap-2 px-3 text-[11px] text-muted-foreground">
                    <span>
                      {t("appendLab.paused")} · {t(`appendLab.pause.${state.pause}`)}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2 text-[11px]"
                      onClick={() => {
                        setEditing(null);
                        dispatch({ type: "resume" });
                        focusComposer();
                      }}
                    >
                      {t("appendLab.resume")}
                    </Button>
                  </div>
                )}
                {state.queue.length === 1 ? (
                  <ul>{row(state.queue[0]!, true)}</ul>
                ) : (
                  <Accordion
                    type="single"
                    collapsible
                    value={expanded || editing ? "queue" : ""}
                    onValueChange={(value) => setExpanded(value === "queue")}
                  >
                    <AccordionItem value="queue" className="border-0">
                      <AccordionTrigger
                        disabled={Boolean(editing)}
                        className="h-9 gap-2 px-3 py-0 text-xs font-normal hover:no-underline [&>svg]:size-3"
                      >
                        <span className="flex min-w-0 flex-1 items-center gap-2">
                          <ChatCircle
                            size={15}
                            className="text-muted-foreground"
                            aria-hidden="true"
                          />
                          {t("appendLab.queueCount", { count: state.queue.length })}
                        </span>
                      </AccordionTrigger>
                      <AccordionContent className="pb-0">
                        <ul>{state.queue.map((item) => row(item, false))}</ul>
                      </AccordionContent>
                    </AccordionItem>
                  </Accordion>
                )}
              </div>
            )}
            <div className="relative rounded-2xl border border-border bg-card shadow-lg focus-within:border-muted-foreground/60">
              <label htmlFor="append-lab-composer" className="sr-only">
                {t("appendLab.inputLabel")}
              </label>
              <Textarea
                id="append-lab-composer"
                ref={composerRef}
                value={state.draft.text}
                placeholder={t(placeholder)}
                aria-describedby="append-lab-keyboard"
                className="min-h-[110px] resize-none rounded-2xl border-0 bg-transparent px-4 py-4 text-sm shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
                onChange={(event) =>
                  dispatch({ type: "draft", draft: { text: event.target.value } })
                }
                onKeyDown={(event) => {
                  if (
                    event.key !== "Enter" ||
                    event.shiftKey ||
                    event.nativeEvent.isComposing ||
                    event.nativeEvent.keyCode === 229
                  )
                    return;
                  event.preventDefault();
                  if (event.repeat) return;
                  if (working && (event.metaKey || event.ctrlKey)) {
                    dispatch({ type: "steer", source: canSend ? "draft" : "all" });
                    focusComposer();
                  } else submit();
                }}
              />
              {(state.draft.reference || state.draft.image || state.draft.skill) && (
                <div className="flex flex-wrap gap-1.5 px-3 pb-2">
                  {(["reference", "image", "skill"] as const)
                    .filter((key) => state.draft[key])
                    .map((key) => {
                      const chip = {
                        reference: {
                          label: "appendLab.reference",
                          remove: "appendLab.removeReference",
                        },
                        image: { label: "appendLab.upload", remove: "appendLab.removeImage" },
                        skill: { label: "appendLab.skill", remove: "appendLab.removeSkill" },
                      }[key];
                      return (
                        <Button
                          key={key}
                          size="sm"
                          variant="secondary"
                          className="h-6 gap-1 px-2 text-[10px]"
                          aria-label={t(chip.remove)}
                          onClick={() => dispatch({ type: "draft", draft: { [key]: false } })}
                        >
                          {t(chip.label)}
                          <X size={10} aria-hidden="true" />
                        </Button>
                      );
                    })}
                </div>
              )}
              <div className="flex items-center justify-between gap-2 px-3 pb-3">
                <div className="flex items-center gap-0.5">
                  <IconButton
                    label={t("appendLab.addReference")}
                    onClick={() => {
                      dispatch({ type: "draft", draft: { reference: true } });
                      focusComposer();
                    }}
                  >
                    <At size={16} />
                  </IconButton>
                  <IconButton
                    label={t("appendLab.addUpload")}
                    onClick={() => {
                      dispatch({ type: "draft", draft: { image: true } });
                      focusComposer();
                    }}
                  >
                    <Paperclip size={16} />
                  </IconButton>
                  <IconButton
                    label={t("appendLab.addSkill")}
                    onClick={() => {
                      dispatch({ type: "draft", draft: { skill: true } });
                      focusComposer();
                    }}
                  >
                    <Sparkle size={16} />
                  </IconButton>
                  <Select defaultValue="agent" disabled={working}>
                    <SelectTrigger
                      className="ml-1 h-7 w-[80px] gap-1 border-0 pl-1 pr-1 text-xs shadow-none"
                      aria-label={t("appendLab.mode")}
                      title={t(working ? "appendLab.modeLocked" : "appendLab.modeHint")}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="agent">{t("appendLab.panelMode")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center gap-3">
                  {working ? (
                    <IconButton
                      label={t("appendLab.stop")}
                      className="size-8 rounded-full bg-primary text-primary-foreground hover:bg-primary/90"
                      onClick={() => {
                        dispatch({ type: "end", status: "stopped" });
                        focusComposer();
                      }}
                    >
                      <Stop size={13} weight="fill" />
                    </IconButton>
                  ) : (
                    <IconButton
                      label={t("appendLab.send")}
                      disabled={!canSend}
                      className="size-8 rounded-full bg-primary text-primary-foreground hover:bg-primary/90"
                      onClick={submit}
                    >
                      <ArrowUp size={17} weight="bold" />
                    </IconButton>
                  )}
                </div>
              </div>
            </div>
            {(state.notice === "full" ||
              state.notice === "duplicate" ||
              state.notice === "emptyEdit") && (
              <p className="mt-2 px-3 text-xs text-muted-foreground">
                {t(`appendLab.notices.${state.notice}`)}
              </p>
            )}
            <p id="append-lab-keyboard" className="sr-only">
              {t("appendLab.keyboardHint")}
            </p>
            <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
              <p key={state.noticeSequence}>
                {state.notice && t(`appendLab.notices.${state.notice}`)}
              </p>
            </div>
          </section>
          <p className="mx-auto mt-8 max-w-[620px] text-[11px] leading-relaxed text-muted-foreground/70">
            {t("appendLab.examplesHint")} {t("appendLab.reloadHint")}
          </p>
        </div>
      </main>
    </TooltipProvider>
  );
}
