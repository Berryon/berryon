import { z } from "zod";
import type { AgentRunStatus } from "./agent";

export const healthSignalSchema = z.enum([
  "delivery",
  "slow",
  "failure",
  "retry",
  "repeat",
  "balance",
  "cancelled",
  "blocked",
  "limit",
  "generation",
  "tool",
  "empty",
]);
export const healthStatusSchema = z.enum(["open", "working", "pending", "verified"]);
export const healthVerdictSchema = z.enum(["candidate", "confirmed", "excluded", "passed"]);
export type HealthSignal = z.infer<typeof healthSignalSchema>;
export type HealthStatus = z.infer<typeof healthStatusSchema>;
export type HealthVerdict = z.infer<typeof healthVerdictSchema>;
export type HealthHit = {
  issueId: string;
  signal: HealthSignal;
  code: string | null;
  firstChunkMs: number | null;
  verdict: HealthVerdict;
};
export type HealthRun = {
  id: string;
  project: string;
  prompt: string | null;
  status: AgentRunStatus;
  createdAt: string;
  durationMs: number;
  version: string | null;
  hits: HealthHit[];
};
export type HealthIssue = {
  id: string;
  signal: HealthSignal;
  fingerprint: string;
  status: HealthStatus;
  revision: number;
  pr: number | null;
  fixVersion: string | null;
  deployedAt: string | null;
  first: string | null;
  latest: string | null;
  count: number;
  users: number;
  passed: number;
};
export type HealthOverview = {
  total: number;
  flagged: number;
  users: number;
  buckets: { start: string; end: string; total: number; flagged: number }[];
  runs: HealthRun[];
  matches: number;
  issues: HealthIssue[];
  scannedAt: string | null;
};
export const healthOverviewSchema = z.object({
  days: z.union([z.literal(1), z.literal(7), z.literal(30)]),
  page: z.number().int().min(1).max(100000),
  search: z.string().trim().max(120).optional(),
  signal: healthSignalSchema.optional(),
  bucket: z.number().int().min(0).max(29).optional(),
  to: z.iso.datetime().optional(),
});
export const healthIssueSchema = z.object({
  issueId: z.guid(),
  page: z.number().int().min(1).max(100000),
});
export type HealthIssueDetail = {
  issue: HealthIssue;
  samples: HealthRun[];
  matches: number;
  checks: HealthRun[];
};
export const healthUpdateSchema = z.object({
  issueId: z.guid(),
  revision: z.number().int().positive(),
  status: healthStatusSchema,
  pr: z.number().int().positive().max(2147483647).nullable(),
  fixVersion: z
    .string()
    .regex(/^[a-f0-9]{7,64}$/)
    .nullable(),
  deployedAt: z.iso.datetime().nullable(),
});
export const healthReviewSchema = z.object({
  issueId: z.guid(),
  revision: z.number().int().positive(),
  runId: z.guid(),
  verdict: healthVerdictSchema.exclude(["candidate"]),
});
export const healthFlagSchema = z.object({
  runId: z.guid(),
  signal: healthSignalSchema.extract(["delivery", "repeat"]),
});
export type HealthOverviewInput = z.infer<typeof healthOverviewSchema>;
export type HealthIssueInput = z.infer<typeof healthIssueSchema>;
export type HealthUpdate = z.infer<typeof healthUpdateSchema>;
export type HealthReview = z.infer<typeof healthReviewSchema>;
export const HEALTH_PAGE_SIZE = 20;
