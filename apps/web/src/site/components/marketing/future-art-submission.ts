import { useEffect, useState } from "react";
import { z } from "zod";
import { GenerationVerificationTimeoutError } from "@/components/auth/turnstile-widget";
import { ApiError } from "@/lib/api";
import { getCurrentUserId } from "@/lib/auth-client";
import { isBillingEnabled } from "@/lib/billing-display";
import {
  buildMarketingToolImageBody,
  type MarketingToolImageBody,
  sendMarketingToolImageBody,
  uploadMarketingToolImage,
} from "@/lib/marketing-tool-client";
import { futureArtSlug } from "../../data/future-art";
import { retroPosterSlug } from "../../data/retro-geometric-poster";
import { storageKey, writeStorage } from "../../lib/marketing-tools-api";

const imageSettings = {
  approvedMicroUsd: z.number().int().nonnegative().optional(),
  model: z.literal("gpt-image-2.6-flare"),
  imageSize: z.literal("1K"),
  numberOfImages: z.literal(1),
  quality: z.literal("medium"),
};
const pendingSchema = z.object({
  key: z.uuid(),
  owner: z.string(),
  body: z.discriminatedUnion("toolSlug", [
    z.strictObject({
      ...imageSettings,
      toolSlug: z.literal(futureArtSlug),
      promptSlug: z.literal("future-art"),
      aspectRatio: z.enum(["1:1", "3:4", "16:9", "auto"]),
      prompt: z.string().optional(),
      referenceImages: z.array(z.string()).length(1).optional(),
    }),
    z.strictObject({
      ...imageSettings,
      toolSlug: z.literal(retroPosterSlug),
      promptSlug: z.literal("retro-geometric-poster"),
      aspectRatio: z.literal("3:4"),
      referenceImages: z.array(z.url()).length(1),
    }),
  ]),
});
type SubmissionTool = typeof futureArtSlug | typeof retroPosterSlug;
type Pending = z.infer<typeof pendingSchema>;
type Input = Parameters<typeof buildMarketingToolImageBody>[0];
type Cache = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function pendingKey(tool: SubmissionTool, owner: string) {
  return storageKey(tool, `pending-submission:${owner}`);
}

export function readMarketingSubmission(
  owner: string,
  cache: Cache,
  tool: SubmissionTool,
): Pending | null {
  const serialized = cache.getItem(pendingKey(tool, owner));
  if (!serialized) return null;
  const record = pendingSchema.parse(JSON.parse(serialized));
  if (record.owner !== owner || record.body.toolSlug !== tool)
    throw new Error("Invalid submission identity");
  if (isBillingEnabled()) record.body.approvedMicroUsd ??= 0;
  return record;
}

function definiteRejection(error: unknown) {
  return (
    error instanceof GenerationVerificationTimeoutError ||
    (error instanceof ApiError &&
      ([400, 401, 402, 403, 422, 429].includes(error.status ?? 0) ||
        error.code === "QUOTE_CHANGED" ||
        error.code === "ACTIVE_GENERATION_LIMIT_REACHED"))
  );
}

export async function submitMarketingImage<T extends { task: { id: string } }>({
  owner,
  cache,
  tool,
  prepare,
  send,
  acknowledge,
}: {
  owner: string;
  cache: Cache;
  tool: SubmissionTool;
  prepare: () => Promise<Input>;
  send: (body: MarketingToolImageBody, attempt: { key: string; owner: string }) => Promise<T>;
  acknowledge: (taskId: string) => void;
}) {
  const previous = readMarketingSubmission(owner, cache, tool);
  const pending =
    previous ??
    pendingSchema.parse({
      key: crypto.randomUUID(),
      owner,
      body: buildMarketingToolImageBody(await prepare()),
    });
  if (pending.body.toolSlug !== tool) throw new Error("Invalid submission tool");
  const slot = pendingKey(tool, owner);
  const serialized = JSON.stringify(pending);
  cache.setItem(slot, serialized);
  function clear() {
    if (cache.getItem(slot) === serialized) cache.removeItem(slot);
  }
  try {
    const result = await send(pending.body, pending);
    acknowledge(result.task.id);
    clear();
    return result;
  } catch (error) {
    // A rejection on replay cannot disprove acceptance of the original request.
    if (!previous && definiteRejection(error)) clear();
    throw error;
  }
}

type Snapshot = { tool: SubmissionTool; owner: string; raw: string; pending: Pending | null };

export function inspectMarketingSubmission(
  owner: string,
  cache: Cache,
  tool: SubmissionTool,
): Snapshot | null {
  const raw = cache.getItem(pendingKey(tool, owner));
  if (!raw) return null;
  try {
    return { tool, owner, raw, pending: readMarketingSubmission(owner, cache, tool) };
  } catch {
    return { tool, owner, raw, pending: null };
  }
}

export function discardMarketingSubmission(
  current: Snapshot,
  owner: string | undefined,
  cache: Cache,
) {
  if (current.owner !== owner) return false;
  const key = pendingKey(current.tool, current.owner);
  if (cache.getItem(key) !== current.raw) return false;
  cache.removeItem(key);
  return true;
}

function inspectBrowser(tool?: SubmissionTool, owner?: string) {
  try {
    return owner && tool ? inspectMarketingSubmission(owner, window.sessionStorage, tool) : null;
  } catch {
    return null;
  }
}

export function useMarketingSubmission(
  tool: SubmissionTool | undefined,
  owner: string | undefined,
  lastTaskKey: string,
  storageError: string,
) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);

  useEffect(() => {
    setSnapshot(inspectBrowser(tool, owner));
  }, [tool, owner]);
  const current = owner === snapshot?.owner && tool === snapshot?.tool ? snapshot : null;
  function discard() {
    if (!current || getCurrentUserId() !== owner) return false;
    try {
      if (!discardMarketingSubmission(current, owner, window.sessionStorage)) return false;
      setSnapshot(null);
      return true;
    } catch {
      return false;
    }
  }
  async function submit(input: Input, file?: File) {
    if (!tool || !owner || getCurrentUserId() !== owner)
      throw new ApiError("Unauthorized", "UNAUTHORIZED", undefined, 401);
    try {
      return await submitMarketingImage({
        tool,
        owner,
        cache: window.sessionStorage,
        prepare: async () => ({
          ...input,
          referenceImageUrl: file ? await uploadMarketingToolImage(file) : undefined,
        }),
        send: sendMarketingToolImageBody,
        acknowledge: (id) => writeStorage(lastTaskKey, id),
      });
    } catch (error) {
      if (
        error instanceof DOMException &&
        ["SecurityError", "QuotaExceededError"].includes(error.name)
      ) {
        throw new Error(storageError, { cause: error });
      }
      throw error;
    } finally {
      if (getCurrentUserId() === owner) setSnapshot(inspectBrowser(tool, owner));
    }
  }
  return {
    pending: current?.pending ?? null,
    unreadable: Boolean(current && !current.pending),
    discard,
    submit,
  };
}
