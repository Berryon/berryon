import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import {
  type CatalogVideoModel,
  getVideoModelConfig,
  type PricingTariffSnapshot,
  setActivePricingTariffs,
} from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { act, cleanup, renderHook } = await import("@testing-library/react");
const { useAgentStore } = await import("./use-agent-store");
const { useAgentVideoModelCatalogSync } = await import("./video-model-catalog-sync");

afterEach(() => {
  cleanup();
  setActivePricingTariffs(null);
  useAgentStore.setState({
    directVideoModel: getVideoModelConfig("veo-3.1-fast-generate-preview"),
    directVideoAspectRatio: "16:9",
    directVideoDuration: 5,
    directVideoResolution: "720p",
    directVideoInputMode: undefined,
    chatVideoModel: getVideoModelConfig("veo-3.1-fast-generate-preview"),
    chatVideoModels: [getVideoModelConfig("veo-3.1-fast-generate-preview")],
  });
});
after(() => dom.restore());

function snapshot(videoModels: CatalogVideoModel[] | undefined): PricingTariffSnapshot {
  return {
    schemaVersion: 1,
    revision: `revision-${Date.now()}-${Math.random()}`,
    updatedAt: "2026-12-19T13:00:00Z",
    profiles: {},
    ...(videoModels !== undefined && { videoModels }),
  };
}

function catalogModel(overrides: Partial<CatalogVideoModel> = {}): CatalogVideoModel {
  return {
    id: "catalog-seedance-sync",
    name: "Seedance Sync",
    adapter: "apimart-seedance-text-v1",
    upstreamModel: "seedance-sync",
    durations: [4, 6],
    defaultDuration: 6,
    aspectRatios: ["16:9", "9:16"],
    defaultResolution: "720p",
    rates: { "480p": 100_000, "720p": 200_000, "1080p": 400_000 },
    ...overrides,
  };
}

test("useAgentVideoModelCatalogSync refreshes same-ID configs and clamps active settings", () => {
  const first = catalogModel();
  setActivePricingTariffs(snapshot([first]));
  const stale = getVideoModelConfig(first.id);
  useAgentStore.setState({
    directVideoModel: stale,
    directVideoAspectRatio: "9:16",
    directVideoDuration: 4,
    directVideoResolution: "480p",
    chatVideoModel: stale,
    chatVideoModels: [stale],
  });

  const { unmount } = renderHook(() => useAgentVideoModelCatalogSync());
  assert.equal(useAgentStore.getState().directVideoModel.id, first.id);

  const updated = catalogModel({
    name: "Seedance Sync Updated",
    durations: [6, 8],
    defaultDuration: 8,
    aspectRatios: ["21:9", "1:1"],
    defaultResolution: "1080p",
    rates: { "720p": 200_000, "1080p": 400_000 },
  });
  act(() => {
    setActivePricingTariffs(snapshot([updated]));
  });
  const synced = useAgentStore.getState();
  assert.equal(synced.directVideoModel.name, "Seedance Sync Updated");
  assert.equal(synced.directVideoAspectRatio, "21:9");
  assert.equal(synced.directVideoDuration, 8);
  assert.equal(synced.directVideoResolution, "1080p");
  assert.equal(synced.chatVideoModel.name, "Seedance Sync Updated");
  assert.equal(synced.chatVideoModels[0]?.name, "Seedance Sync Updated");

  act(() => {
    setActivePricingTariffs(snapshot(undefined));
  });
  const unavailable = useAgentStore.getState();
  assert.equal(unavailable.directVideoModel.id, first.id);
  assert.equal(unavailable.chatVideoModel.id, first.id);
  assert.equal(unavailable.directVideoDuration, 8);
  assert.equal(unavailable.directVideoResolution, "1080p");
  unmount();
});
