import type { PdpPackDefinition } from "@repo/shared";
import { ceramicDripperPack } from "./ceramic-dripper";

/**
 * Pack registry. A new category is a new definition file plus one entry here; the generator,
 * QA and board code never change.
 */
export const pdpPacks: Record<string, PdpPackDefinition> = {
  "ceramic-dripper": ceramicDripperPack,
};

export function getPdpPack(packId: string): PdpPackDefinition {
  const pack = pdpPacks[packId];
  if (!pack) throw new Error(`Unknown pack: ${packId}`);
  return pack;
}
