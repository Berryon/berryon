import { z } from "zod";

export const securityEventListInputSchema = z
  .object({
    search: z.string().trim().max(256).default(""),
    outcome: z.enum(["allowed", "rejected", "error"]).optional(),
    from: z.string().datetime({ offset: true }).optional(),
    to: z.string().datetime({ offset: true }).optional(),
    page: z.number().int().min(1).max(1000).default(1),
    limit: z.number().int().min(1).max(100).default(30),
  })
  .refine((input) => !input.from || !input.to || Date.parse(input.from) <= Date.parse(input.to), {
    message: "Start must precede end",
    path: ["to"],
  });
export type SecurityEventListInput = z.infer<typeof securityEventListInputSchema>;

const nullableText = z.string().nullable();
export const securityEventListResponseSchema = z.object({
  events: z.array(
    z.object({
      id: z.guid(),
      createdAt: z.string().datetime(),
      event: z.string(),
      requestId: nullableText,
      userId: nullableText,
      actorUserId: nullableText,
      sessionHash: nullableText,
      deviceHash: nullableText,
      taskId: z.guid().nullable(),
      path: nullableText,
      ip: nullableText,
      ipHash: nullableText,
      ipTrusted: z.boolean(),
      country: nullableText,
      asn: z.number().nullable(),
      hostingOrVpnAsn: z.boolean().nullable(),
      userAgent: nullableText,
      source: nullableText,
      model: nullableText,
      outcome: z.string(),
      reason: nullableText,
      policyVersion: nullableText,
      verification: nullableText,
      clearanceExpiresAt: nullableText,
      httpStatus: z.number().nullable(),
      email: nullableText,
      taskStatus: nullableText,
      finishedAt: nullableText,
    }),
  ),
  pagination: z.object({ page: z.number(), limit: z.number(), total: z.number() }),
  rewards: z.array(
    z.object({
      id: z.guid(),
      createdAt: z.string().datetime(),
      email: nullableText,
      userId: nullableText,
      ipHash: nullableText,
      deviceHash: nullableText,
      status: z.string(),
      reason: nullableText,
      amount: z.number(),
      type: z.string(),
    }),
  ),
  rewardsTruncated: z.boolean(),
});
export type SecurityEventListResponse = z.infer<typeof securityEventListResponseSchema>;
