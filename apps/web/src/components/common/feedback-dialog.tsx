import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { ChatDots, CheckCircle } from "@phosphor-icons/react";
import { FEEDBACK_TYPES, type FeedbackType } from "@repo/shared";
import { useMutation } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

interface FeedbackDialogProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: React.ReactNode;
}

export function FeedbackDialog({ open, onOpenChange, trigger }: FeedbackDialogProps) {
  const { t } = useTranslation("common");
  const [internalOpen, setInternalOpen] = useState(false);
  const [type, setType] = useState<FeedbackType>("general");
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const successTimeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const isControlled = open !== undefined;
  const dialogOpen = open ?? internalOpen;

  const clearSuccessTimeout = useCallback(() => {
    if (successTimeoutRef.current === undefined) return;
    clearTimeout(successTimeoutRef.current);
    successTimeoutRef.current = undefined;
  }, []);

  const resetFeedbackState = useCallback(() => {
    setSubmitted(false);
    setMessage("");
    setType("general");
  }, []);

  const updateDialogOpen = (nextOpen: boolean) => {
    if (!isControlled) setInternalOpen(nextOpen);
    onOpenChange?.(nextOpen);
  };

  const handleDialogOpenChange = (nextOpen: boolean) => {
    clearSuccessTimeout();
    if (!nextOpen && submitted) resetFeedbackState();
    updateDialogOpen(nextOpen);
  };

  useEffect(() => {
    if (dialogOpen) return;
    clearSuccessTimeout();
    if (submitted) resetFeedbackState();
  }, [clearSuccessTimeout, dialogOpen, resetFeedbackState, submitted]);

  useEffect(() => clearSuccessTimeout, [clearSuccessTimeout]);

  const mutation = useMutation({
    mutationFn: async () => {
      const response = await api.api.feedback.$post({
        json: { type, message },
      });
      const json = await response.json();
      if (!json.success) {
        throw new Error(json.error?.message || t("feedback.submitFailed"));
      }
      return json.data;
    },
    onSuccess: () => {
      clearSuccessTimeout();
      setSubmitted(true);
      successTimeoutRef.current = setTimeout(() => {
        successTimeoutRef.current = undefined;
        resetFeedbackState();
        updateDialogOpen(false);
      }, 2000);
    },
  });

  const handleSubmit = () => {
    if (message.trim().length < 10) return;
    mutation.mutate();
  };

  return (
    <>
      {trigger ? (
        <button type="button" className="contents" onClick={() => handleDialogOpenChange(true)}>
          {trigger}
        </button>
      ) : !isControlled ? (
        <Button
          variant="ghost"
          size="icon"
          onClick={() => handleDialogOpenChange(true)}
          className="h-9 w-9"
          title={t("feedback.send")}
        >
          <ChatDots className="h-4 w-4" />
        </Button>
      ) : null}

      <AlertDialog open={dialogOpen} onOpenChange={handleDialogOpenChange}>
        <AlertDialogContent
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            messageRef.current?.focus();
          }}
        >
          {submitted ? (
            <div className="flex flex-col items-center gap-3 py-8">
              <CheckCircle className="h-12 w-12 text-[#22C55E]" />
              <p className="text-lg font-medium">{t("feedback.thanksTitle")}</p>
              <p className="text-sm text-muted-foreground">{t("feedback.thanksDescription")}</p>
            </div>
          ) : (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>{t("feedback.send")}</AlertDialogTitle>
                <AlertDialogDescription>{t("feedback.description")}</AlertDialogDescription>
              </AlertDialogHeader>

              <div className="space-y-4 py-2">
                <div className="space-y-2">
                  <Label>{t("feedback.type")}</Label>
                  <div className="flex gap-2">
                    {FEEDBACK_TYPES.map((feedbackType) => (
                      <Button
                        key={feedbackType}
                        variant={type === feedbackType ? "default" : "outline"}
                        size="sm"
                        onClick={() => setType(feedbackType)}
                      >
                        {feedbackType === "bug"
                          ? t("feedback.types.bug")
                          : feedbackType === "feature"
                            ? t("feedback.types.feature")
                            : t("feedback.types.general")}
                      </Button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="feedback-message">{t("feedback.message")}</Label>
                  <textarea
                    ref={messageRef}
                    id="feedback-message"
                    className="flex min-h-[120px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                    placeholder={t("feedback.messagePlaceholder")}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                  />
                  {message.length > 0 && message.length < 10 && (
                    <p className="text-xs text-destructive">{t("feedback.messageTooShort")}</p>
                  )}
                </div>
              </div>

              <AlertDialogFooter>
                <Button variant="outline" onClick={() => handleDialogOpenChange(false)}>
                  {t("feedback.cancel")}
                </Button>
                <Button
                  onClick={handleSubmit}
                  disabled={mutation.isPending || message.trim().length < 10}
                >
                  {mutation.isPending ? t("feedback.submitting") : t("feedback.submit")}
                </Button>
              </AlertDialogFooter>

              {mutation.isError && (
                <p className="text-center text-sm text-destructive">{mutation.error.message}</p>
              )}
            </>
          )}
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
