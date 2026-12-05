import { CopyIcon, ImageSquareIcon, SparkleIcon, XIcon } from "@phosphor-icons/react";
import { useEffect, useId, useRef, useState } from "react";
import { BerryonLoader } from "@/components/common/berryon-loader";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import { authClient, useSession } from "@/lib/auth-client";
import { promptFirstPurchase } from "@/lib/first-purchase";
import { saveHomeAgentDraft } from "@/lib/home-agent-draft";
import { analyzeImageToPrompt, uploadMarketingToolImage } from "@/lib/marketing-tool-client";
import { getLocalizedPublicPath } from "@/lib/public-locale";
import { ROUTES } from "@/lib/routes";
import { MarketingAuthModal } from "../../../marketing/components/marketing/MarketingAuthModal";
import {
  type ReferenceImageState,
  readReferenceImageFile,
} from "../../../marketing/components/marketing/marketing-tool-reference-image";
import type { ImageToPromptCopy } from "../../../marketing/data/image-to-prompt";
import { accountCopy } from "../../../marketing/data/locales/account";
import { componentCopy } from "../../../marketing/data/locales/components";
import type { MarketingLocale } from "../../../marketing/lib/i18n";

type Analysis = Awaited<ReturnType<typeof analyzeImageToPrompt>>["analysis"];

function AnalysisList({
  labels,
  values,
}: {
  labels: ImageToPromptCopy["fields"];
  values: Record<string, string>;
}) {
  return (
    <dl className="mt-4 grid gap-3 text-sm">
      {Object.entries(values).map(([key, value]) => (
        <div className="grid grid-cols-[7rem_1fr] gap-3 border-border/75 border-b pb-3" key={key}>
          <dt className="text-muted-foreground">{labels[key as keyof typeof labels]}</dt>
          <dd className="text-foreground leading-6">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ImageToPromptTool({
  copy,
  locale,
}: {
  copy: ImageToPromptCopy;
  locale: MarketingLocale;
}) {
  const inputId = useId();
  const { data: session, isPending: sessionPending, refetch } = useSession();
  const currentAttempt = useRef(0);
  const referenceMounted = useRef(true);
  useEffect(() => {
    referenceMounted.current = true;
    return () => {
      referenceMounted.current = false;
      currentAttempt.current += 1;
    };
  }, []);
  const [authOpen, setAuthOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [paymentRequired, setPaymentRequired] = useState<false | "credits" | "subscription">(false);
  const [image, setImage] = useState<ReferenceImageState | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [prompt, setPrompt] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [copied, setCopied] = useState(false);

  useEffect(
    () => () => {
      if (image?.previewUrl) URL.revokeObjectURL(image.previewUrl);
    },
    [image?.previewUrl],
  );

  const chooseFile = async (file: File | null) => {
    if (!file || submitting) return;
    const attempt = ++currentAttempt.current;
    const read = await readReferenceImageFile(file);
    if (attempt !== currentAttempt.current || !referenceMounted.current) {
      if (!read.error) URL.revokeObjectURL(read.previewUrl);
      return;
    }
    if (read.error) {
      setError(copy.uploadHint);
      return;
    }
    setImage(read);
    setAnalysis(null);
    setPrompt("");
    setError(null);
    setPaymentRequired(false);
  };

  const submit = async (userId = session?.user.id) => {
    if (!image?.file || submitting || submittingRef.current) {
      if (!image?.file) setError(copy.uploadRequired);
      return;
    }
    if (!userId) {
      setAuthOpen(true);
      return;
    }
    const attempt = currentAttempt.current + 1;
    currentAttempt.current = attempt;
    submittingRef.current = true;
    setSubmitting(true);
    setError(null);
    setPaymentRequired(false);
    try {
      if (await promptFirstPurchase(userId)) return;
      const imageUrl = await uploadMarketingToolImage(image.file);
      const data = await analyzeImageToPrompt(imageUrl);
      if (attempt !== currentAttempt.current) return;
      setAnalysis(data.analysis);
      setPrompt(data.analysis.prompt);
    } catch (submitError) {
      if (attempt !== currentAttempt.current) return;
      if (submitError instanceof ApiError && submitError.code === "UNAUTHORIZED") {
        setAuthOpen(true);
      } else if (
        submitError instanceof ApiError &&
        ["INSUFFICIENT_CREDITS", "LIMIT_REACHED", "SUBSCRIPTION_REQUIRED"].includes(
          submitError.code ?? "",
        )
      ) {
        setError(copy.insufficientCredits);
        const requiresSubscription = ["LIMIT_REACHED", "SUBSCRIPTION_REQUIRED"].includes(
          submitError.code ?? "",
        );
        setPaymentRequired(requiresSubscription ? "subscription" : "credits");
      } else {
        setError(submitError instanceof Error ? submitError.message : copy.uploadRequired);
      }
    } finally {
      if (attempt === currentAttempt.current) {
        submittingRef.current = false;
        setSubmitting(false);
      }
    }
  };

  const copyPrompt = async () => {
    if (!prompt.trim()) return;
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setError(copy.copyUnavailable);
    }
  };

  const useInCanvas = () => {
    if (!prompt.trim()) return;
    saveHomeAgentDraft({ prompt: prompt.trim(), skill: null, referenceImages: [] });
    window.location.assign(ROUTES.HOME);
  };

  return (
    <section className="mx-auto w-full max-w-7xl px-4 pb-20 md:px-6" id="image-to-prompt-tool">
      <div className="public-tool-workbench overflow-hidden rounded-2xl border border-border/75 bg-card/30 p-4 md:p-5">
        <div className="public-tool-grid">
          <div className="min-w-0">
            <div className="flex items-center justify-between gap-3">
              <label className="flex items-center gap-2 font-semibold text-sm" htmlFor={inputId}>
                <ImageSquareIcon className="h-4 w-4 text-muted-foreground" />
                {copy.upload}
              </label>
              {image ? (
                <Button
                  aria-label={copy.remove}
                  disabled={submitting}
                  onClick={() => {
                    currentAttempt.current += 1;
                    setImage(null);
                    setAnalysis(null);
                    setPrompt("");
                    setError(null);
                    setPaymentRequired(false);
                  }}
                  size="icon"
                  type="button"
                  variant="ghost"
                >
                  <XIcon />
                </Button>
              ) : null}
            </div>
            <label
              className="public-tool-reference mt-4 grid h-60 cursor-pointer place-items-center overflow-hidden rounded-xl border border-dashed border-border bg-background p-5 text-center transition hover:bg-muted/40"
              htmlFor={inputId}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                chooseFile(event.dataTransfer.files[0] ?? null);
              }}
            >
              {image ? (
                <img // cdn-image-ok: src is a local blob URL from readReferenceImageFile.
                  alt={image.fileName}
                  className="public-tool-media"
                  src={image.previewUrl}
                />
              ) : (
                <span className="grid gap-3 text-muted-foreground text-sm">
                  <ImageSquareIcon className="mx-auto h-7 w-7" />
                  <span>{copy.dropHint}</span>
                  <span className="text-xs">{copy.uploadHint}</span>
                </span>
              )}
            </label>
            <input
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              disabled={submitting}
              id={inputId}
              onChange={(event) => {
                chooseFile(event.currentTarget.files?.[0] ?? null);
                event.currentTarget.value = "";
              }}
              type="file"
            />
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button
                disabled={sessionPending || submitting || !image}
                onClick={() => void submit()}
                type="button"
              >
                {submitting ? <BerryonLoader size="inline" /> : <SparkleIcon />}
                <span className="inline-grid">
                  <span
                    className="col-start-1 row-start-1"
                    style={{ visibility: submitting ? "hidden" : "visible" }}
                  >
                    {copy.analyze}
                  </span>
                  <span
                    className="col-start-1 row-start-1"
                    style={{ visibility: submitting ? "visible" : "hidden" }}
                  >
                    {copy.analyzing}
                  </span>
                </span>
              </Button>
              <span className="text-muted-foreground text-sm">{copy.credit}</span>
            </div>
            {error ? (
              <p className="mt-3 text-destructive text-sm" role="alert">
                {error}{" "}
                {paymentRequired ? (
                  <a
                    className="underline underline-offset-2"
                    href={getLocalizedPublicPath(`/pricing?tab=${paymentRequired}`, locale)}
                  >
                    {paymentRequired === "subscription"
                      ? copy.subscription
                      : accountCopy[locale].buyCredits}
                  </a>
                ) : null}
              </p>
            ) : null}
          </div>

          <div className="min-w-0 max-h-[var(--public-tool-preview-height)] overflow-y-auto overscroll-contain">
            {analysis ? (
              <div className="grid gap-8">
                <section>
                  <h2 className="font-semibold">{copy.observed}</h2>
                  <p className="mt-1 text-muted-foreground text-sm">{copy.observedHint}</p>
                  <AnalysisList labels={copy.fields} values={analysis.observed} />
                </section>
                <section>
                  <h2 className="font-semibold">{copy.inferred}</h2>
                  <p className="mt-1 text-muted-foreground text-sm">{copy.inferredHint}</p>
                  <AnalysisList labels={copy.fields} values={analysis.inferred} />
                </section>
                <section>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-semibold">{copy.prompt}</h2>
                      <p className="mt-1 text-muted-foreground text-sm">{copy.promptHint}</p>
                    </div>
                    <Button
                      onClick={() => void copyPrompt()}
                      size="sm"
                      type="button"
                      variant="outline"
                    >
                      <CopyIcon /> {copied ? copy.copied : copy.copy}
                    </Button>
                  </div>
                  <textarea
                    aria-label={copy.prompt}
                    className="public-tool-textarea mt-4 w-full rounded-xl border border-input bg-background p-3 text-sm leading-6 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    onChange={(event) => setPrompt(event.target.value)}
                    value={prompt}
                  />
                  <Button className="mt-3" onClick={useInCanvas} type="button" variant="secondary">
                    {copy.canvas}
                  </Button>
                </section>
              </div>
            ) : (
              <div className="public-tool-preview grid place-items-center text-center text-muted-foreground text-sm">
                <p>{copy.uploadRequired}</p>
              </div>
            )}
          </div>
        </div>
      </div>
      <MarketingAuthModal
        copy={componentCopy[locale].marketingToolRunner.auth}
        onAuthenticated={async () => {
          const refreshed = await authClient.getSession();
          await refetch();
          if (refreshed.data?.user.id) void submit(refreshed.data.user.id);
        }}
        onOpenChange={setAuthOpen}
        open={authOpen}
      />
    </section>
  );
}
