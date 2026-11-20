import { CheckCircleIcon, CursorClickIcon } from "@phosphor-icons/react";
import {
  type AgentQuestion,
  type AgentQuestionCandidate,
  validateAgentQuestionAnswer,
} from "@repo/shared";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Shimmer } from "@/components/ui/shimmer";
import { Textarea } from "@/components/ui/textarea";
import { useAgentQuestionCanvasPick } from "@/stores/use-agent-question-canvas-pick";
import { useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { matchesQuestionCanvasImage } from "./agent-question-canvas-picker";

interface AgentQuestionCardProps {
  question: AgentQuestion;
  busy?: boolean;
  error?: string;
  onAnswer?: (question: AgentQuestion, answer: string | string[]) => void;
  onCancel?: (question: AgentQuestion) => void;
  onRefresh?: (question: AgentQuestion) => void;
}

export function AgentQuestionCard({
  question,
  busy = false,
  error,
  onAnswer,
  onCancel,
  onRefresh,
}: AgentQuestionCardProps) {
  const { t } = useTranslation("canvas");
  const id = useId();
  const canvasButton = useRef<HTMLButtonElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const promptElement = useRef<HTMLParagraphElement>(null);
  const [text, setText] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [localError, setLocalError] = useState("");
  const editor = useAgentStore((state) => state.editorRef);
  const activeProjectId = useAgentStore((state) => state.activeProjectId);
  const isWorking = useAgentStore((state) => state.isWorking);
  const projectId = useAIStore((state) => state.projectId);
  const isPicking = useAgentQuestionCanvasPick((state) => state.pick?.ownerId === id);
  const questionPrompt = question.question;
  const { kind, prompt } = questionPrompt;
  const pending = question.status === "pending";
  const mayAnswer = pending && !busy && !isWorking && Boolean(onAnswer);
  const canPick =
    mayAnswer &&
    kind === "image" &&
    editor &&
    projectId === activeProjectId &&
    projectId &&
    questionPrompt.candidates.some((candidate) => candidate.shapeId);
  const currentError = localError || error;
  const errorId = `${id}-error`;
  const promptId = `${id}-prompt`;

  useEffect(() => {
    const currentPick = useAgentQuestionCanvasPick.getState().pick;
    if (
      currentPick?.ownerId === id &&
      (!canPick || currentPick.projectId !== projectId || currentPick.editor !== editor)
    ) {
      useAgentQuestionCanvasPick.getState().close(id);
    }
  }, [canPick, editor, id, projectId]);

  useEffect(() => () => useAgentQuestionCanvasPick.getState().close(id), [id]);

  const dismissPicker = () => {
    useAgentQuestionCanvasPick.getState().close(id);
    requestAnimationFrame(() => canvasButton.current?.focus());
  };

  const reportStaleImage = () => {
    setLocalError(t("chat.question.candidateUnavailable"));
    if (useAgentQuestionCanvasPick.getState().pick?.ownerId === id) dismissPicker();
    onRefresh?.(question);
  };

  const answer = (value: string | string[]) => {
    if (!mayAnswer) return;
    const validated = validateAgentQuestionAnswer(questionPrompt, value);
    if (validated === null) return;
    setLocalError("");
    useAgentQuestionCanvasPick.getState().close(id);
    onAnswer?.(question, validated);
    requestAnimationFrame(() => promptElement.current?.focus());
  };

  const chooseImage = (candidate: AgentQuestionCandidate) => {
    const aiState = useAIStore.getState();
    const agentState = useAgentStore.getState();
    if (
      candidate.shapeId &&
      (!editor ||
        projectId !== aiState.projectId ||
        activeProjectId !== projectId ||
        activeProjectId !== agentState.activeProjectId ||
        agentState.editorRef !== editor)
    ) {
      setLocalError(t("chat.question.candidateUnavailable"));
      return;
    }
    if (candidate.shapeId && editor && !matchesQuestionCanvasImage(editor, candidate)) {
      reportStaleImage();
      return;
    }
    answer(candidate.id);
  };

  const openPicker = () => {
    if (!canPick || !editor || !projectId || kind !== "image") return;
    if (isPicking) {
      dismissPicker();
      return;
    }
    setLocalError("");
    useAIStore.getState().exitPickRefImageMode();
    useAgentQuestionCanvasPick.getState().open({
      ownerId: id,
      projectId,
      editor,
      candidates: questionPrompt.candidates,
      onPick: chooseImage,
      onStale: reportStaleImage,
      onDismiss: dismissPicker,
    });
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!mayAnswer) return;
    const value = kind === "text" ? text.trim() : selected;
    if (value.length === 0) {
      setLocalError(
        t(kind === "text" ? "chat.question.requireText" : "chat.question.requireChoice"),
      );
      form.current?.querySelector<HTMLElement>("textarea, input")?.focus();
      return;
    }
    answer(value);
  };

  let finalAnswer = "";
  if (typeof question.answer === "string") {
    finalAnswer = question.answer;
    if (kind === "image") {
      finalAnswer =
        questionPrompt.candidates.find((item) => item.id === question.answer)?.label ?? "";
    }
  } else if (question.answer) {
    finalAnswer = question.answer.join(t("chat.question.answerSeparator"));
  }
  const answerLabel = kind === "text" ? "chat.question.answeredText" : "chat.question.answered";

  return (
    <section
      aria-labelledby={promptId}
      className="grid w-full gap-2.5 rounded-xl border border-border bg-background/60 p-3"
    >
      <p
        ref={promptElement}
        id={promptId}
        tabIndex={-1}
        className="whitespace-pre-wrap wrap-anywhere text-sm font-medium text-foreground focus:outline-hidden"
      >
        {prompt}
      </p>
      {pending ? (
        <>
          {busy ? (
            <Shimmer className="text-xs text-muted-foreground" role="status">
              {t("chat.question.sending")}
            </Shimmer>
          ) : (
            <p className="text-xs text-muted-foreground">{t("chat.question.waiting")}</p>
          )}
          {(kind === "text" || kind === "multiple") && (
            <form ref={form} className="grid gap-2" onSubmit={submit}>
              {kind === "text" ? (
                <Textarea
                  aria-labelledby={promptId}
                  aria-describedby={currentError ? errorId : undefined}
                  aria-invalid={Boolean(currentError)}
                  rows={2}
                  maxLength={4000}
                  value={text}
                  className="min-h-16 resize-y"
                  disabled={!mayAnswer}
                  onChange={(event) => {
                    setText(event.currentTarget.value);
                    setLocalError("");
                  }}
                />
              ) : (
                <fieldset
                  aria-labelledby={promptId}
                  aria-describedby={currentError ? errorId : undefined}
                  aria-invalid={Boolean(currentError)}
                  disabled={!mayAnswer}
                  className="grid gap-1"
                >
                  {questionPrompt.options.map((option, index) => (
                    <label
                      key={option}
                      htmlFor={`${id}-option-${index}`}
                      className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-border bg-card px-2.5 py-1.5 text-sm has-disabled:cursor-default has-disabled:opacity-50"
                    >
                      <Input
                        id={`${id}-option-${index}`}
                        type="checkbox"
                        className="size-4 shrink-0 cursor-pointer accent-primary"
                        checked={selected.includes(option)}
                        onChange={(event) => {
                          setSelected(
                            event.currentTarget.checked
                              ? [...selected, option]
                              : selected.filter((value) => value !== option),
                          );
                          setLocalError("");
                        }}
                      />
                      <span className="wrap-anywhere">{option}</span>
                    </label>
                  ))}
                </fieldset>
              )}
              <Button type="submit" size="sm" className="justify-self-start" disabled={!mayAnswer}>
                {t("chat.question.submit")}
              </Button>
            </form>
          )}
          {kind === "single" && (
            <fieldset aria-labelledby={promptId} className="grid gap-1">
              {questionPrompt.options.map((option) => (
                <Button
                  key={option}
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-auto min-h-9 justify-start whitespace-normal py-1.5 text-left wrap-anywhere"
                  disabled={!mayAnswer}
                  onClick={() => answer(option)}
                >
                  {option}
                </Button>
              ))}
            </fieldset>
          )}
          {kind === "image" && (
            <>
              <fieldset aria-labelledby={promptId} className="grid grid-cols-3 gap-1.5">
                {questionPrompt.candidates.map((candidate) => (
                  <Button
                    key={candidate.id}
                    type="button"
                    variant="outline"
                    className="h-auto min-w-0 flex-col items-stretch gap-1 rounded-lg p-1"
                    disabled={!mayAnswer}
                    onClick={() => chooseImage(candidate)}
                  >
                    <CdnImage
                      className="aspect-[1.65] w-full rounded-[4px] bg-muted object-cover"
                      src={candidate.url}
                      loading="lazy"
                    />
                    <span className="truncate px-0.5 text-left text-xs" title={candidate.label}>
                      {candidate.label}
                    </span>
                  </Button>
                ))}
              </fieldset>
              {questionPrompt.candidates.length === 0 && (
                <p className="text-xs text-muted-foreground">{t("chat.question.noImages")}</p>
              )}
              {canPick && (
                <Button
                  ref={canvasButton}
                  type="button"
                  size="sm"
                  variant="outline"
                  className="justify-self-start"
                  aria-pressed={isPicking}
                  onClick={openPicker}
                >
                  <CursorClickIcon aria-hidden="true" />
                  {t("chat.question.pickOnCanvas")}
                </Button>
              )}
            </>
          )}
          <div id={errorId} aria-live="polite" className="empty:hidden text-xs text-destructive">
            {currentError}
          </div>
          {onCancel && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="justify-self-start"
              disabled={busy}
              onClick={() => {
                useAgentQuestionCanvasPick.getState().close(id);
                onCancel(question);
              }}
            >
              {t("chat.question.cancel")}
            </Button>
          )}
        </>
      ) : (
        <div role="status" className="flex items-start gap-1.5 text-xs text-muted-foreground">
          {question.status === "answered" && (
            <CheckCircleIcon aria-hidden="true" className="size-4 shrink-0" />
          )}
          <p className="whitespace-pre-wrap wrap-anywhere">
            {question.status === "answered"
              ? t(answerLabel, { answer: finalAnswer })
              : t("chat.question.cancelled")}
          </p>
        </div>
      )}
    </section>
  );
}
