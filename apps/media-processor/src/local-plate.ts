import { MEDIA_CANONICAL_CDN_HOST } from "@repo/shared/media-location";
import { createBridgeCapability } from "./capability.js";
import { isResultKey } from "./policy.js";

// Only the private service binding issues reads. A copied plate must also belong
// to the destination task, attempt and output index.
export async function localPlateRead(
  env: Pick<Env, "LOCAL_COMPOSITION_SESSION" | "R2_BRIDGE_SECRET">,
  sourceUrl: string,
  deadlineAt: number,
  prefix: "generation-prepared" | "generation-results",
  expectedKey?: string,
) {
  const url = new URL(sourceUrl);
  const key = url.pathname.slice(1);
  if (
    !env.LOCAL_COMPOSITION_SESSION ||
    sourceUrl !== `https://${MEDIA_CANONICAL_CDN_HOST}/${key}` ||
    !isResultKey(key) ||
    !key.startsWith(`${prefix}/`) ||
    !/-plate\/\d+$/.test(key) ||
    (expectedKey !== undefined && key !== expectedKey)
  )
    return {};
  const expiresAt = Math.min(deadlineAt, Date.now() + 60_000);
  const token = await createBridgeCapability(env.R2_BRIDGE_SECRET, `read:${key}`, expiresAt);
  return { localPlateRead: { key, token } };
}
