import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import {
  type DeliverableBindings,
  type DeliverableQuoteRequest,
  type DeliverableSkillDefinition,
  generateImageTaskSchema,
  getDefaultGptImage2Dimensions,
  getImageModelConfig,
  MAX_UPLOAD_SIZE,
  publicMediaAssets,
  validateSkillInputs,
} from "@repo/shared";
import { and, eq, isNotNull, sql } from "drizzle-orm";
import { db } from "../../../db";
import { aiImages, assets, mediaUploads, user } from "../../../db/schema";
import { env } from "../../../env";
import {
  assertPrintLogo,
  DeliverableInputError,
  shapeDeliverableText,
} from "../../../lib/deliverable-inputs";
import { getMicroUsdToReserve, getProviderModel } from "../../../lib/generation-task-pricing";
import {
  assertImageGenerationParameters,
  GenerationTaskSubmissionError,
} from "../../../lib/generation-task-service-helpers";
import { assertMediaResourceAccess, mediaResourceKey } from "../../../lib/media-resource-access";
import { readR2Bytes } from "../../../lib/r2";
import { isSelfHostMode } from "../../../lib/self-host-mode";
import { getReferenceImageSizing } from "../image-reference-sizing";
import { getProductSkillDefinition } from "../skill-registry";
import { describeSlot, expandPlan, quotePredecessors } from "./slot-plan";

export function reject(
  message: string,
  code = "BAD_REQUEST",
  status: 400 | 402 | 403 | 404 | 409 = 400,
): never {
  throw new GenerationTaskSubmissionError(message, status, code);
}
export function isDeliverablesEnabled() {
  return process.env.AGENT_DELIVERABLE_SKILLS_ENABLED !== "false";
}
export function requireEnabled() {
  if (!isDeliverablesEnabled()) reject("Deliverables unavailable", "NOT_FOUND", 404);
}
function canonical(value: unknown): string {
  return JSON.stringify(value, (_k, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, v[k]]),
        )
      : v,
  );
}
export function fingerprint(value: unknown) {
  return createHash("sha256").update(canonical(value)).digest("hex");
}
export function quoteSignature(data: unknown, prior?: string) {
  const expiry = prior === undefined ? Date.now() + 15 * 60_000 : Number(prior.split(".")[0]);
  if (!Number.isSafeInteger(expiry) || expiry <= Date.now())
    reject("Quote expired", "QUOTE_CHANGED", 409);
  const mac = createHmac("sha256", env.BETTER_AUTH_SECRET)
    .update(canonical(["deliverables-v1", expiry, data]))
    .digest("base64url");
  const token = `${expiry}.${mac}`;
  if (
    prior !== undefined &&
    (Buffer.byteLength(prior) !== Buffer.byteLength(token) ||
      !timingSafeEqual(Buffer.from(prior), Buffer.from(token)))
  )
    reject("Quote changed", "QUOTE_CHANGED", 409);
  return { quoteToken: token, expiresAt: new Date(expiry).toISOString() };
}
type Size = { width: number; height: number };
const officialResources = new Map(
  Object.values(publicMediaAssets).map((asset) => [new URL(asset.url).pathname.slice(1), asset]),
);
export async function verifyBindings(
  userId: string,
  definition: DeliverableSkillDefinition,
  bindings: DeliverableBindings,
  projectId?: string,
  reader: Pick<typeof db, "select"> = db,
) {
  const sizes = new Map<string, Size>();
  if (Object.keys(bindings).some((key) => !definition.inputs.some((role) => role.key === key)))
    reject("Unknown input role");
  const problems = validateSkillInputs(definition.inputs, bindings);
  const problem = problems[0];
  if (problem) {
    const label = problem.reason === "missing" ? "Missing" : "Invalid";
    reject(`${label} input role: ${problem.role}`);
  }
  for (const role of definition.inputs) {
    const values = bindings[role.key] ?? [];
    if (values.length > role.max) reject(`Too many values for ${role.key}`);
    if (role.kind !== "image") continue;
    const keys = new Set<string>();
    for (const value of values) {
      if (typeof value === "string") reject("Image inputs require a confirmed resource");
      const key = mediaResourceKey(value.resource);
      if (keys.has(key)) reject("Repeated image reference");
      keys.add(key);
      if (reader === db) await assertMediaResourceAccess(userId, [value.resource]);
      const official = officialResources.get(key);
      if (official?.contentType === value.mediaType) {
        if (official.width && official.height)
          sizes.set(value.resource, { width: official.width, height: official.height });
        continue;
      }
      const [upload] = await reader
        .select({
          width: mediaUploads.width,
          height: mediaUploads.height,
          mime: mediaUploads.mimeType,
          project: mediaUploads.projectId,
        })
        .from(mediaUploads)
        .where(
          and(
            eq(mediaUploads.userId, userId),
            eq(mediaUploads.r2Key, key),
            isNotNull(mediaUploads.confirmedAt),
          ),
        );
      const [image] = upload
        ? []
        : await reader
            .select({
              width: aiImages.width,
              height: aiImages.height,
              mime: aiImages.mimeType,
              project: aiImages.projectId,
            })
            .from(aiImages)
            .where(
              and(
                eq(aiImages.userId, userId),
                eq(aiImages.r2Key, key),
                eq(aiImages.status, "completed"),
              ),
            );
      const [library] =
        upload || image
          ? []
          : await reader
              .select({ width: assets.width, height: assets.height, mime: assets.mimeType })
              .from(assets)
              .where(and(eq(assets.userId, userId), eq(assets.r2Key, key)));
      const record = upload ?? image;
      if (
        (record?.mime ?? library?.mime) !== value.mediaType ||
        (projectId && record?.project && record.project !== projectId)
      )
        reject("Image is unavailable in this project", "FORBIDDEN", 403);
      const size = record ?? library;
      if (size?.width && size.height)
        sizes.set(value.resource, { width: size.width, height: size.height });
    }
  }
  await validateRenderInputs(definition, bindings);
  return sizes;
}
async function validateStoredPrintLogo(url: string) {
  let bytes: Buffer;
  try {
    bytes = await readR2Bytes(mediaResourceKey(url), MAX_UPLOAD_SIZE);
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "NoSuchKey" || error.name === "NotFound")
        reject("Missing input role logo: upload the original PNG again");
      if (["Uploaded object is empty", "Uploaded image exceeds size limit"].includes(error.message))
        reject(`Invalid input role logo: ${error.message}`);
    }
    throw error;
  }
  await assertPrintLogo(bytes);
}
// Quote, submission, and saved-pack retry paths all verify the authorized bindings here.
async function validateRenderInputs(
  def: DeliverableSkillDefinition,
  bindings: DeliverableBindings,
) {
  const validatedMarks = new Set<string>();
  for (const slot of expandPlan(def)) {
    const template = def.slots.find((recipe) => recipe.key === slot.role)?.composition?.template;
    if (template !== "campaign" && template !== "carousel" && !template?.startsWith("print-"))
      continue;
    const placeholders = quotePredecessors(slot);
    const { render, textRoles } = describeSlot(def, bindings, "", slot, placeholders);
    try {
      if (
        render?.overlayUrl &&
        render.template.startsWith("print-") &&
        !validatedMarks.has(render.overlayUrl)
      ) {
        await validateStoredPrintLogo(render.overlayUrl);
        validatedMarks.add(render.overlayUrl);
      }
      if (render && (render.template === "campaign" || render.template === "carousel")) {
        await shapeDeliverableText(render, textRoles);
      }
    } catch (error) {
      if (error instanceof DeliverableInputError) reject(error.message);
      throw error;
    }
  }
}
export async function pricePlan(
  def: DeliverableSkillDefinition,
  input: DeliverableQuoteRequest,
  sizes: Map<string, Size>,
) {
  const slots = expandPlan(def);
  const models: string[] = [];
  for (const slot of slots) {
    const placeholders = quotePredecessors(slot);
    const { request } = describeSlot(def, input.roleBindings, input.direction, slot, placeholders);
    const gen = def.slots.find((s) => s.key === slot.role)!.generation;
    if (request.type === "image_generate" && gen.operation === "image_generate") {
      for (const dep of placeholders) {
        const pixels = def.slots.find((s) => s.key === dep.assetId.split(".")[0])?.finalPixels;
        if (pixels) sizes.set(dep.url, pixels);
      }
      const ref = request.request.referenceImages?.[0];
      let size = ref && gen.framing !== "fixed" ? sizes.get(ref) : undefined;
      if (!size && (gen.framing === "source" || (ref && gen.framing === "prefer-source")))
        reject("Source dimensions are unavailable");
      if (!size && getImageModelConfig(gen.model).supportsCustomDimensions)
        size = getDefaultGptImage2Dimensions(gen.aspectRatio);
      if (size) {
        const { aspectRatio, width, height } = getReferenceImageSizing(
          gen.model,
          gen.imageSize,
          size,
        ).suggestedParameters;
        slot.framing = { aspectRatio, width, height };
        Object.assign(request.request, slot.framing);
      }
      assertImageGenerationParameters(request.request);
      if (!generateImageTaskSchema.safeParse(request.request).success)
        reject("Unsupported generation request");
    }
    slot.microUsd = await getMicroUsdToReserve(request);
    models.push(getProviderModel(request));
  }
  return {
    slots,
    models,
    breakdown: slots.map((s) => ({ slotKey: s.key, microUsd: s.microUsd })),
    total: slots.reduce((n, s) => n + s.microUsd, 0),
  };
}
export async function prepareQuote(
  userId: string,
  input: DeliverableQuoteRequest,
  prior?: string,
  projectId?: string,
) {
  // New quoted jobs need the background consumer. Conversational skills
  // can run independently even when the legacy sweep is not configured.
  if (process.env.AGENT_DELIVERABLE_SKILLS_ENABLED !== "true")
    reject("Quoted deliverables unavailable", "NOT_FOUND", 404);
  const snapshot = getProductSkillDefinition(input.skillId);
  if (!snapshot || snapshot.category === "style" || snapshot.version !== input.version)
    reject("Skill version unavailable", "QUOTE_CHANGED", 409);
  const sizes = await verifyBindings(userId, snapshot, input.roleBindings, projectId);
  const { slots, breakdown, total } = await pricePlan(snapshot, input, sizes);
  const signature = quoteSignature(
    {
      userId,
      input,
      snapshot: fingerprint(snapshot),
      breakdown,
      framing: slots.map((s) => s.framing ?? null),
    },
    prior,
  );
  const billingEnabled = !isSelfHostMode();
  const [account] = await db
    .select({ balanceMicroUsd: billingEnabled ? user.balanceMicroUsd : sql<number>`0` })
    .from(user)
    .where(eq(user.id, userId));
  if (!account) reject("Account unavailable", "NOT_FOUND", 404);
  if (prior && billingEnabled && account.balanceMicroUsd < total)
    reject("Insufficient balance", "INSUFFICIENT_BALANCE", 402);
  return {
    snapshot,
    slots,
    quote: { breakdown, total, ...signature },
    eligible: true,
    availableMicroUsd: billingEnabled ? account.balanceMicroUsd : null,
  };
}
