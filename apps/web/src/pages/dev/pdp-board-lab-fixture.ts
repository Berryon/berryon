import type { PdpBoardDocument } from "@repo/shared";
import fixture from "./pdp-board-lab-fixture.json";

/**
 * Real pilot output for the ceramic dripper pack, with assets on the media CDN.
 * Regenerate with the PDP pack pipeline; this file is a dev fixture, not product data.
 */
export const pdpBoardLabFixture = fixture as PdpBoardDocument;
