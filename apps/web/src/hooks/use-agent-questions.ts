import type { AgentQuestion } from "@repo/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AgentQuestionError,
  answerAgentQuestion,
  cancelAgentQuestion,
  continueAgentQuestion,
  isQuestionOwner,
  refreshAgentQuestion,
} from "@/lib/agent/agent-questions";
import { useSession } from "@/lib/auth-client";
import { requestCanvasSaveAndWait } from "@/lib/canvas-events";
import { isProjectRealtimeConnected, subscribeProjectRealtime } from "@/lib/project-realtime";
import { getUnsettledAgentQuestion, useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { agentEventKeys } from "./use-agent-events";
import { agentMessageKeys } from "./use-agent-messages";

export function useAgentQuestions() {
  const { data: session, isPending } = useSession();
  const userId = session?.user.id;
  const projectId = useAIStore((state) => state.projectId);
  const activeProjectId = useAgentStore((state) => state.activeProjectId);
  const hasUnsettledQuestion = useAgentStore((state) =>
    state.chatHistory.some(getUnsettledAgentQuestion),
  );
  const { t } = useTranslation("canvas");
  const queryClient = useQueryClient();
  const ownerKey =
    !isPending && userId && projectId === activeProjectId ? `${userId}:${projectId}` : null;
  const mutation = useRef<{ ownerKey: string; questionId: string } | null>(null);
  const refreshingQuestion = useRef<string | null>(null);
  const [submitted, setSubmitted] = useState<typeof mutation.current>(null);
  const [error, setError] = useState<
    (NonNullable<typeof mutation.current> & { message: string }) | null
  >(null);

  useEffect(() => {
    if (!ownerKey || !projectId || !userId || !hasUnsettledQuestion) return;
    const owner = { projectId, userId };
    const controller = new AbortController();
    let fetching = false;
    const refresh = async () => {
      if (fetching || document.visibilityState === "hidden" || !isQuestionOwner(owner)) return;
      fetching = true;
      try {
        const history = useAgentStore.getState().chatHistory;
        for (const message of history) {
          const question = getUnsettledAgentQuestion(message);
          if (question && !controller.signal.aborted) {
            const current = await refreshAgentQuestion(owner, question, controller.signal).catch(
              () => undefined,
            );
            const { editorRef, isWorking } = useAgentStore.getState();
            if (
              current?.question.status === "answered" &&
              current.runStatus === "running" &&
              (current.canContinue || current.clientDeliveries?.length) &&
              !controller.signal.aborted &&
              !isWorking &&
              editorRef
            ) {
              await continueAgentQuestion(owner, editorRef, current.question).catch(
                () => undefined,
              );
            }
          }
        }
      } finally {
        fetching = false;
      }
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    const scheduleNext = () => {
      if (controller.signal.aborted) return;
      const intervalMs = isProjectRealtimeConnected(projectId) ? 10_000 : 5_000;
      timer = setTimeout(() => {
        void refresh().finally(scheduleNext);
      }, intervalMs);
    };
    void refresh().finally(scheduleNext);
    const unsubscribeRealtime = subscribeProjectRealtime(projectId, (event) => {
      if (event.kind === "agent_question") {
        void refresh();
      }
    });
    const onActive = () => void refresh();
    window.addEventListener("focus", onActive);
    window.addEventListener("online", onActive);
    return () => {
      controller.abort();
      if (timer !== undefined) clearTimeout(timer);
      unsubscribeRealtime();
      window.removeEventListener("focus", onActive);
      window.removeEventListener("online", onActive);
    };
  }, [ownerKey, projectId, userId, hasUnsettledQuestion]);

  const submit = useCallback(
    async (question: AgentQuestion, answer?: string | string[]) => {
      if (!ownerKey || !projectId || !userId || mutation.current?.ownerKey === ownerKey) return;
      const owner = { projectId, userId };
      if (!isQuestionOwner(owner)) return;
      const state = useAgentStore.getState();
      const stillPending = state.chatHistory.some((message) =>
        message.segments.some(
          (segment) =>
            segment.type === "question" &&
            segment.question.id === question.id &&
            segment.question.status === "pending",
        ),
      );
      if (!stillPending || (answer !== undefined && (state.isWorking || !state.editorRef))) return;

      const attempt = { ownerKey, questionId: question.id };
      mutation.current = attempt;
      setSubmitted(attempt);
      setError(null);
      try {
        if (answer !== undefined && state.editorRef) {
          await answerAgentQuestion(owner, state.editorRef, question, answer);
        } else {
          await cancelAgentQuestion(owner, question);
        }
      } catch (failure) {
        const current = await refreshAgentQuestion(owner, question).catch(() => undefined);
        if (
          isQuestionOwner(owner) &&
          mutation.current === attempt &&
          (!current || current.question.status === "pending")
        ) {
          const staleImage =
            failure instanceof AgentQuestionError &&
            failure.status === 409 &&
            question.question.kind === "image" &&
            current?.question.status === "pending";
          setError({
            ...attempt,
            message: t(
              staleImage ? "chat.question.candidateUnavailable" : "chat.question.requestFailed",
            ),
          });
        }
      } finally {
        if (isQuestionOwner(owner)) {
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: agentMessageKeys.detail(projectId) }),
            queryClient.invalidateQueries({ queryKey: agentEventKeys.detail(projectId) }),
          ]);
        }
        if (mutation.current === attempt) {
          mutation.current = null;
          setSubmitted(null);
        }
      }
    },
    [ownerKey, projectId, queryClient, t, userId],
  );

  const onAnswerQuestion = useCallback(
    (question: AgentQuestion, answer: string | string[]) => {
      void submit(question, answer);
    },
    [submit],
  );

  const onCancelQuestion = useCallback(
    (question: AgentQuestion) => {
      void submit(question);
    },
    [submit],
  );

  const refreshStaleImage = useCallback(
    (question: AgentQuestion) => {
      if (!ownerKey || !projectId || !userId || question.question.kind !== "image") return;
      const owner = { projectId, userId };
      if (!isQuestionOwner(owner)) return;
      const key = `${ownerKey}:${question.id}`;
      if (refreshingQuestion.current === key) return;
      refreshingQuestion.current = key;
      void requestCanvasSaveAndWait(undefined, true)
        .then(() => refreshAgentQuestion(owner, question))
        .catch(() => undefined)
        .finally(() => {
          if (refreshingQuestion.current === key) refreshingQuestion.current = null;
        });
    },
    [ownerKey, projectId, userId],
  );

  return {
    onAnswerQuestion,
    onCancelQuestion,
    onRefreshQuestion: refreshStaleImage,
    questionError: error?.ownerKey === ownerKey ? error : undefined,
    busyQuestionId: submitted?.ownerKey === ownerKey ? submitted.questionId : undefined,
  };
}
