import { afterEach, describe, expect, it, vi } from "vitest";
import { env } from "../env";
import { runLayerDService } from "./layerd-service-adapter";

describe("runLayerDService", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("parses the isolated LayerD service contract", async () => {
    const originalUrl = env.LAYERD_SERVICE_URL;
    const originalToken = env.LAYERD_SERVICE_TOKEN;
    Object.assign(env, {
      LAYERD_SERVICE_URL: "https://layerd.internal",
      LAYERD_SERVICE_TOKEN: "test-token",
    });

    const fetchMock = vi.fn(async (_input: URL, _init?: RequestInit) => {
      return new Response(
        JSON.stringify({
          totalDurationMs: 450,
          timings: { decompositionMs: 400, postprocessMs: 50 },
          layers: [
            {
              type: "background",
              index: 0,
              bbox: { x: 0, y: 0, w: 1, h: 1 },
              imageDataUrl: "data:image/png;base64,YQ==",
              width: 32,
              height: 32,
              quality: { alphaCoverage: 1, bboxArea: 1 },
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      const result = await runLayerDService({
        imageUrl: "https://img.berryon.art/source.png",
        maxIterations: 2,
      });

      expect(result.layers).toHaveLength(1);
      expect(fetchMock).toHaveBeenCalledWith(
        new URL("https://layerd.internal/v1/decompose"),
        expect.objectContaining({
          method: "POST",
          headers: expect.any(Headers),
        }),
      );
      const request = fetchMock.mock.calls[0]?.[1];
      if (!request) throw new Error("Expected LayerD request options");
      expect((request.headers as Headers).get("authorization")).toBe("Bearer test-token");
      expect(JSON.parse(String(request.body))).toMatchObject({ maxIterations: 2 });
    } finally {
      Object.assign(env, {
        LAYERD_SERVICE_URL: originalUrl,
        LAYERD_SERVICE_TOKEN: originalToken,
      });
    }
  });
});
