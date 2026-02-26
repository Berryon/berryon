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
import { FEEDBACK_TYPES, type FeedbackType } from "@repo/shared";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2, MessageSquarePlus } from "lucide-react";
import { useState } from "react";

const TYPE_LABELS: Record<FeedbackType, string> = {
  bug: "Bug Report",
  feature: "Feature Request",
  general: "General Feedback",
};

export function FeedbackDialog() {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<FeedbackType>("general");
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const mutation = useMutation({
    mutationFn: async () => {
      const response = await api.api.feedback.$post({
        json: { type, message },
      });
      const json = await response.json();
      if (!json.success) {
        throw new Error(json.error?.message || "Failed to submit feedback");
      }
      return json.data;
    },
    onSuccess: () => {
      setSubmitted(true);
      setTimeout(() => {
        setOpen(false);
        setSubmitted(false);
        setMessage("");
        setType("general");
      }, 2000);
    },
  });

  const handleSubmit = () => {
    if (message.trim().length < 10) return;
    mutation.mutate();
  };

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        onClick={() => setOpen(true)}
        className="h-9 w-9"
        title="Send Feedback"
      >
        <MessageSquarePlus className="h-4 w-4" />
      </Button>

      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          {submitted ? (
            <div className="flex flex-col items-center gap-3 py-8">
              <CheckCircle2 className="h-12 w-12 text-green-500" />
              <p className="text-lg font-medium">Thank you for your feedback!</p>
              <p className="text-sm text-muted-foreground">We appreciate your input.</p>
            </div>
          ) : (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>Send Feedback</AlertDialogTitle>
                <AlertDialogDescription>
                  Help us improve Berryon. Bug reports, feature requests, and general feedback are
                  all welcome.
                </AlertDialogDescription>
              </AlertDialogHeader>

              <div className="space-y-4 py-2">
                <div className="space-y-2">
                  <Label>Type</Label>
                  <div className="flex gap-2">
                    {FEEDBACK_TYPES.map((t) => (
                      <Button
                        key={t}
                        variant={type === t ? "default" : "outline"}
                        size="sm"
                        onClick={() => setType(t)}
                      >
                        {TYPE_LABELS[t]}
                      </Button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="feedback-message">Message</Label>
                  <textarea
                    id="feedback-message"
                    className="flex min-h-[120px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                    placeholder="Describe your feedback in detail..."
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                  />
                  {message.length > 0 && message.length < 10 && (
                    <p className="text-xs text-destructive">
                      Message must be at least 10 characters
                    </p>
                  )}
                </div>
              </div>

              <AlertDialogFooter>
                <Button variant="outline" onClick={() => setOpen(false)}>
                  Cancel
                </Button>
                <Button
                  onClick={handleSubmit}
                  disabled={mutation.isPending || message.trim().length < 10}
                >
                  {mutation.isPending ? "Submitting..." : "Submit Feedback"}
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
