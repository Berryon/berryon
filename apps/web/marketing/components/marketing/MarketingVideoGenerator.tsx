import { marketingVideoGenerateSchema, quoteVideoCredits } from "@repo/shared";
import { useEffect, useRef, useState } from "react";
import { ApiError, api, unwrap } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { generationCommandHeaders } from "@/lib/generation-command-headers";
import { getMarketingToolTask } from "@/lib/marketing-tool-client";
import { pollTask } from "@/lib/poll-task";
import { componentCopy } from "../../data/locales/components";
import { getSeedance25Copy } from "../../data/locales/seedance-2-5";
import { getLocalizedPath, type MarketingLocale } from "../../lib/i18n";
import {
  ACTIVE_TASK_STATUSES,
  type MarketingToolTaskSummary,
  readStorage,
  removeStorage,
  writeStorage,
} from "../../lib/marketing-tools-api";
import { MarketingAuthModal } from "./MarketingAuthModal";

type PendingRequest = {
  key: string;
  body: { prompt: string; duration: number; aspectRatio: string };
};
export function MarketingVideoGenerator({ locale }: { locale: MarketingLocale }) {
  const copy = getSeedance25Copy(locale);
  const { data: session, isPending, refetch } = useSession();
  const userId = session?.user.id;
  const key = `berryon:seedance-2-5:${userId ?? "guest"}`;
  const [prompt, setPrompt] = useState("");
  const [duration, setDuration] = useState(5);
  const [aspectRatio, setAspectRatio] = useState("16:9");
  const [task, setTask] = useState<MarketingToolTaskSummary | null>(null);
  const [taskId, setTaskId] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingRequest | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [paywall, setPaywall] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const submittingRef = useRef(false);
  const owner = useRef(userId);
  owner.current = userId;
  const credits = quoteVideoCredits({
    modelId: "seedance-2.5",
    duration,
    resolution: "720p",
  }).finalCredits;
  const active = Boolean(taskId && (!task || ACTIVE_TASK_STATUSES.has(task.status)));
  const locked = submitting || active || Boolean(pending);
  const result =
    task?.status === "succeeded"
      ? task.results?.find((item) => item.mediaType === "video")
      : undefined;

  useEffect(() => {
    setTask(null);
    setError(null);
    setPaywall(false);
    setTaskId(userId ? readStorage(`${key}:task`) : null);
    setPending(null);
    if (!userId) return;
    const saved = readStorage(`${key}:pending`);
    if (saved) {
      try {
        const value = JSON.parse(saved) as PendingRequest;
        if (typeof value.key === "string" && typeof value.body?.prompt === "string") {
          setPending(value);
          setPrompt(value.body.prompt);
          setDuration(value.body.duration);
          setAspectRatio(value.body.aspectRatio);
        }
      } catch {
        removeStorage(`${key}:pending`);
      }
    }
  }, [key, userId]);

  useEffect(() => {
    if (!taskId || !userId) return;
    return pollTask(
      async () => {
        const next = await getMarketingToolTask(taskId);
        if (!next) throw new Error(copy.missing);
        return next;
      },
      (next) => {
        setTask(next);
        setError(null);
      },
      (error) => {
        const missing = error instanceof Error && error.message === copy.missing;
        setError(missing ? copy.missing : copy.pollingError);
        if (missing) {
          setTaskId(null);
          removeStorage(`${key}:task`);
        }
      },
      4000,
    );
  }, [taskId, userId, key, copy]);

  async function generate() {
    if (submittingRef.current || active) return;
    if (!userId) {
      setAuthOpen(true);
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    setError(null);
    setPaywall(false);
    const request = pending ?? {
      key: crypto.randomUUID(),
      body: { prompt: prompt.trim(), duration, aspectRatio },
    };
    setPending(request);
    writeStorage(`${key}:pending`, JSON.stringify(request));
    try {
      const response = await unwrap(
        api.api["marketing-tools"].video.$post(
          { json: marketingVideoGenerateSchema.parse(request.body) },
          { headers: { ...(await generationCommandHeaders()), "Idempotency-Key": request.key } },
        ),
      );
      writeStorage(`${key}:task`, response.task.id);
      removeStorage(`${key}:pending`);
      if (owner.current !== userId) return;
      setPending(null);
      setTask(response.task);
      setTaskId(response.task.id);
    } catch (err) {
      if (owner.current !== userId) return;
      const definitive =
        err instanceof ApiError &&
        [
          "BAD_REQUEST",
          "INVALID_VIDEO_PARAMETERS",
          "UNAUTHORIZED",
          "INSUFFICIENT_CREDITS",
          "PAYMENT_REQUIRED",
          "SUBSCRIPTION_REQUIRED",
          "ACTIVE_GENERATION_LIMIT_REACHED",
          "GENERATION_CONTENT_BLOCKED",
        ].includes(err.code ?? "");
      if (definitive) {
        setPending(null);
        removeStorage(`${key}:pending`);
      }
      const creditError =
        err instanceof ApiError &&
        ["INSUFFICIENT_CREDITS", "PAYMENT_REQUIRED", "SUBSCRIPTION_REQUIRED"].includes(
          err.code ?? "",
        );
      setPaywall(creditError);
      let message = definitive ? copy.rejected : copy.error;
      if (creditError) message = copy.paywall;
      if (err instanceof ApiError && err.code === "ACTIVE_GENERATION_LIMIT_REACHED")
        message = copy.queueFull;
      setError(message);
      if (err instanceof ApiError && err.code === "UNAUTHORIZED") setAuthOpen(true);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  let buttonText = userId ? copy.generate : copy.login;
  if (pending) buttonText = copy.retry;
  if (submitting || active) buttonText = copy.busy;
  return (
    <section id="generate" className="my-12 border-y border-black/10 py-10">
      <h2 className="font-serif text-3xl">{copy.toolTitle}</h2>
      <p className="mt-3 text-sm text-muted-foreground">{copy.settings}</p>
      <div className="mt-7 grid gap-8 lg:grid-cols-2">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void generate();
          }}
          className="space-y-5"
        >
          <label className="block text-sm font-medium" htmlFor="video-prompt">
            {copy.prompt}
          </label>
          <textarea
            id="video-prompt"
            required
            maxLength={6000}
            rows={8}
            disabled={locked}
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            placeholder={copy.promptPlaceholder}
            className="w-full rounded-xl border border-black/15 bg-white p-4 text-sm leading-6 disabled:opacity-60"
          />
          <div className="flex gap-5">
            <label className="text-sm">
              {copy.duration}
              <select
                value={duration}
                disabled={locked}
                onChange={(event) => setDuration(Number(event.target.value))}
                className="ml-3 rounded-lg border p-2"
              >
                {[5, 10, 15, 30].map((value) => (
                  <option key={value} value={value}>
                    {value}
                    {copy.seconds}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              {copy.ratio}
              <select
                value={aspectRatio}
                disabled={locked}
                onChange={(event) => setAspectRatio(event.target.value)}
                className="ml-3 rounded-lg border p-2"
              >
                {["16:9", "9:16", "1:1"].map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
          </div>
          <p className="text-sm">
            <strong>{credits}</strong> {copy.credits}
          </p>
          <button
            type="submit"
            disabled={isPending || submitting || active || !prompt.trim()}
            className="rounded-full bg-black px-6 py-3 text-sm text-white disabled:opacity-40"
          >
            {buttonText}
          </button>
          <p className="text-xs leading-6 text-muted-foreground">{copy.note}</p>
          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
          {paywall && (
            <a
              className="block underline"
              href={getLocalizedPath("/pricing?tab=subscription", locale)}
            >
              {copy.plans}
            </a>
          )}
        </form>
        <div aria-live="polite" className="min-w-0 self-start">
          {result ? (
            <>
              <video
                controls
                muted
                playsInline
                preload="metadata"
                src={result.url}
                className="max-h-[34rem] w-full rounded-xl bg-black"
              />
              <a
                href={result.url}
                target="_blank"
                rel="noreferrer"
                className="mt-4 inline-block text-sm underline"
              >
                {copy.download}
              </a>
            </>
          ) : (
            <div className="flex aspect-video items-center justify-center rounded-xl bg-black/[0.035] p-6 text-center text-sm text-muted-foreground">
              {active ? copy.busy : copy.empty}
            </div>
          )}
          {task?.status === "failed" && (
            <p role="alert" className="mt-4 text-sm text-red-700">
              {copy.failed}
            </p>
          )}
          {task?.status === "cancelled" && <p className="mt-4 text-sm">{copy.cancelled}</p>}
        </div>
      </div>
      <MarketingAuthModal
        copy={componentCopy[locale].marketingToolRunner.auth}
        open={authOpen && !session}
        onOpenChange={setAuthOpen}
        onAuthenticated={async () => {
          await refetch();
          setAuthOpen(false);
        }}
      />
    </section>
  );
}
