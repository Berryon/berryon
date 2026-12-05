import { z } from "zod";

export const FEEDBACK_TYPES = ["bug", "feature", "general"] as const;
export type FeedbackType = (typeof FEEDBACK_TYPES)[number];

export const FEEDBACK_STATUSES = ["open", "in_progress", "resolved", "closed"] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

export const createFeedbackSchema = z.object({
  type: z.enum(FEEDBACK_TYPES),
  message: z.string().min(10, "Message must be at least 10 characters").max(2000),
});

export type CreateFeedbackInput = z.infer<typeof createFeedbackSchema>;
