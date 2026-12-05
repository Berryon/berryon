import { describe, expect, it, vi } from "vitest";
import { buildFalBriaLayerizeSubmission, createFalBriaLayerizeProviderAdapter } from "./decompose";
import { parseBriaLayerResult } from "./decompose-result";

const task = {
  taskId: "task",
  status: "running" as const,
  provider: "fal",
  providerModel: "bria-ad-delayer",
  requestPayload: {
    operation: "decompose",
    payload: {
      imageUrl: "https://img.berryon.ai/ad.png",
      model: "bria-ad-delayer",
      textMode: "font",
    },
  },
  stateVersion: 1,
  cancellationRequestedAt: null,
};
const attempt = {
  attemptId: "attempt",
  attemptNumber: 1,
  submissionKey: "key",
  providerEndpoint: "bria/ad-delayer",
  inputFingerprint: "a".repeat(64),
  providerRequestId: "request/id",
  providerDeadlineAt: "2099-01-01T00:00:00.000Z",
  pollCount: 0,
};
// Fields from the paid 2026-09-19 kinetic-runner validation; supplier asset identity removed.
const bbox = { x: 40, y: 90, width: 142.98, height: 51.04 };
const textStyle = {
  color: "#FFFFFF",
  font_family: 'Inter, "Helvetica Neue", Arial, sans-serif',
  font_weight: 900,
  font_size_px: 68.93,
  letter_spacing_px: 0.25,
  uppercase: true,
  underline: false,
  no_wrap: true,
  line_height: 1,
  align_y: "center",
  italic: false,
};
const text = {
  id: "text_2_font",
  type: "text",
  subtype: "primary_copy",
  z_order: 5,
  bbox,
  text: "RUN",
  text_style: textStyle,
};
const document = {
  canvas: { width: 640, height: 800 },
  layers: [
    {
      id: "shape_1",
      type: "vector",
      subtype: "decorative",
      z_order: 2,
      bbox: { x: 398.02, y: -64.96, width: 316.03, height: 316 },
      style: { background_color: "#EBFA50", border_radius_percent: 50 },
    },
    {
      id: "text_2_svg",
      type: "image",
      subtype: "primary_copy",
      z_order: 4,
      bbox: { x: 43, y: 92, width: 137, height: 51 },
      asset_path: "https://temp.bria.ai/deflatter/test/public/assets/extracted/text_2.svg",
      image_fit: { object_fit: "contain" },
      hidden: true,
    },
    text,
    { ...text, id: "text_4", z_order: 8, text: "Cloud-knit trainer • 214 g" },
  ],
};
const fullCanvas = { x: 0, y: 0, ...document.canvas };
const emptyBackground = {
  id: "empty",
  type: "vector",
  subtype: "background",
  z_order: 0,
  bbox: fullCanvas,
};
const filledBackground = {
  ...emptyBackground,
  id: "fill",
  type: "image",
  z_order: 1,
  style: { background_color: "#123456" },
};
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });

describe("Bria AD Delayer", () => {
  it("preserves Bria's per-corner radii for vector previews, styled backgrounds and raster images", () => {
    const corners = [15, 15, 0, 0];
    const style = {
      background_color: "#123456",
      border_radius_px: 6,
      border_radius_corners_px: corners,
    };
    const outputs = parseBriaLayerResult(
      {
        canvas: document.canvas,
        layers: [
          { ...emptyBackground, id: "card", subtype: "decorative", style },
          { ...filledBackground, style },
          {
            ...filledBackground,
            id: "picture",
            z_order: 2,
            style,
            asset_path: "https://temp.bria.ai/picture.png",
          },
        ],
      },
      "font",
    );
    const expected = { kind: "vector", borderRadius: 6, borderRadiusCorners: corners };
    for (const output of outputs.slice(0, 2)) {
      expect(output.layerRender?.content).toMatchObject(expected);
      expect(output.layerMetadata?.editable).toMatchObject(expected);
    }
    expect(outputs[2]?.layerMetadata?.imageStyle).toMatchObject(expected);
  });

  it("retains the percentage radius when Bria returns null for its corner tuple", () => {
    const [output] = parseBriaLayerResult(
      {
        canvas: document.canvas,
        layers: [
          {
            ...emptyBackground,
            style: { border_radius_percent: 25, border_radius_corners_px: null },
          },
        ],
      },
      "font",
    );
    expect(output?.layerRender?.content).toMatchObject({ borderRadius: 160 });
    expect(output?.layerRender?.content).not.toHaveProperty("borderRadiusCorners");
  });

  it("falls back to the uniform radius and keeps the other layers for a malformed corner override", () => {
    for (const corners of [
      [15, 15, 0],
      [15, 15, 0, 0, 0],
      [-1, 15, 0, 0],
      [4097, 15, 0, 0],
      [Infinity, 15, 0, 0],
      ["15", 15, 0, 0],
    ]) {
      const [background, copy] = parseBriaLayerResult(
        {
          canvas: document.canvas,
          layers: [
            {
              ...emptyBackground,
              style: {
                background_color: "#123456",
                border_radius_px: 5,
                border_radius_corners_px: corners,
              },
            },
            text,
          ],
        },
        "font",
      );
      expect(background?.layerRender?.content).toMatchObject({ color: "#123456", borderRadius: 5 });
      expect(background?.layerRender?.content).not.toHaveProperty("borderRadiusCorners");
      expect(copy?.layerMetadata?.editable).toMatchObject({ kind: "text", text: "RUN" });
    }
  });

  it("handles Niva's empty background, style-only image and image corner style", () => {
    const outputs = parseBriaLayerResult(
      {
        canvas: document.canvas,
        layers: [
          {
            id: "canvas_background",
            type: "vector",
            subtype: "background",
            z_order: 0,
            bbox: fullCanvas,
            style: { background_color: "#EEE9E1" },
          },
          {
            id: "background_1",
            type: "image",
            subtype: "background",
            z_order: 1,
            bbox: fullCanvas,
          },
          {
            id: "shape_2",
            type: "image",
            subtype: "decorative",
            z_order: 8,
            bbox,
            style: { background_color: "#1A1A1A" },
          },
          {
            id: "image_3",
            type: "image",
            subtype: "logo",
            z_order: 9,
            bbox,
            asset_path: "https://temp.bria.ai/logo.png",
            style: { border_radius_px: 8 },
          },
        ],
      },
      "font",
    );
    expect(outputs).toHaveLength(3);
    expect(outputs[1]).toMatchObject({
      index: 1,
      layerRender: { content: { kind: "vector", color: "#1A1A1A" } },
    });
    expect(outputs[2]?.layerMetadata?.imageStyle).toMatchObject({ borderRadius: 8 });
    expect(() =>
      parseBriaLayerResult(
        {
          canvas: document.canvas,
          layers: [{ id: "product", type: "image", subtype: "product", z_order: 0, bbox }],
        },
        "font",
      ),
    ).toThrow("missing its asset");
  });
  it("retains the visible background, outline and editable fallback when Bria omits defaults", () => {
    const { line_height: _omitted, ...style } = textStyle;
    const outputs = parseBriaLayerResult(
      {
        canvas: document.canvas,
        layers: [
          emptyBackground,
          { ...text, hidden: true, text_style: style },
          { ...document.layers[1], hidden: false },
          filledBackground,
        ],
      },
      "font",
    );
    expect(outputs).toHaveLength(2);
    expect(outputs[0]).toMatchObject({
      layerRender: { content: { kind: "vector", color: "#123456" } },
      layerMetadata: { zOrder: 1, layerType: "background" },
    });
    expect(outputs[1]).toMatchObject({
      sourceUrl: expect.stringContaining("text_2.svg"),
      layerMetadata: {
        hidden: false,
        zOrder: 4,
        editable: { kind: "text", text: "RUN", lineHeight: 1.2 },
      },
    });
  });

  it.each([
    [],
    [{ ...filledBackground, bbox }],
    [{ ...filledBackground, hidden: true }],
    [{ ...filledBackground, style: { border_radius_px: 5 } }],
    [{ ...filledBackground, style: { background_color: "#FFFFFF00" } }],
    [{ ...filledBackground, subtype: "decorative" }],
  ])("rejects a placeholder without a visible full-canvas background", (...alternatives) => {
    expect(() =>
      parseBriaLayerResult(
        {
          canvas: document.canvas,
          layers: [emptyBackground, ...alternatives],
        },
        "font",
      ),
    ).toThrow();
  });

  it("rejects a style-less foreground vector and an invalid explicit line height", () => {
    for (const invalid of [
      { ...emptyBackground, subtype: "product" },
      { ...text, text_style: { ...textStyle, line_height: 0 } },
    ]) {
      expect(() =>
        parseBriaLayerResult(
          {
            canvas: document.canvas,
            layers: [filledBackground, invalid],
          },
          "font",
        ),
      ).toThrow();
    }
  });

  it("rejects an asset-bearing vector masquerading as an empty background", () => {
    expect(() =>
      parseBriaLayerResult(
        {
          canvas: document.canvas,
          layers: [
            { ...emptyBackground, asset_path: "https://temp.bria.ai/source.png" },
            filledBackground,
          ],
        },
        "font",
      ),
    ).toThrow();
  });

  it.each(["font", "svg"] as const)(
    "preserves separate layers when a %s pair lacks an image asset",
    (mode) => {
      const outline = { ...document.layers[1], id: "logo_svg", hidden: false };
      const layers = [
        filledBackground,
        { ...emptyBackground, type: "image", id: "text_2_svg" },
        text,
        outline,
        { ...emptyBackground, type: "image", id: "logo_font" },
        { ...filledBackground, id: "tag_svg", subtype: "product", z_order: 6 },
        { ...text, id: "tag_font", z_order: 7 },
        { ...outline, id: "icon_svg", z_order: 8 },
        { ...filledBackground, id: "icon_font", subtype: "product", z_order: 9 },
      ];
      const outputs = parseBriaLayerResult({ canvas: document.canvas, layers }, mode);
      expect(outputs.map((output) => output.layerMetadata?.zOrder)).toEqual([1, 4, 5, 6, 7, 8, 9]);
      expect(outputs.filter((output) => output.sourceUrl)).toHaveLength(2);
      expect(
        outputs.filter((output) => output.layerMetadata?.editable?.kind === "text"),
      ).toHaveLength(2);
      expect(outputs.every((output) => !output.layerMetadata?.pairId)).toBe(true);
    },
  );

  it("preserves the moon poster border-only vector instead of rendering it transparent", () => {
    const outputs = parseBriaLayerResult(
      {
        canvas: document.canvas,
        layers: [
          {
            id: "shape_1",
            type: "vector",
            subtype: "decorative",
            z_order: 3,
            bbox: { x: 32, y: 32, width: 576, height: 736 },
            style: { border_width_px: 2, border_color: "#ECD099" },
          },
        ],
      },
      "font",
    );
    expect(outputs[0]).toMatchObject({
      layerRender: { content: { color: "#00000000", borderWidth: 2, borderColor: "#ECD099" } },
      layerMetadata: { editable: { borderWidth: 2, borderColor: "#ECD099" } },
    });
  });
  it("preserves out-of-canvas geometry, collapses text pairs, and renders standalone text", () => {
    const outputs = parseBriaLayerResult(document, "font");
    expect(outputs).toHaveLength(3);
    expect(outputs[0]).toMatchObject({
      layerRender: { content: { kind: "vector", borderRadius: 158 } },
      layerMetadata: {
        layoutBounds: { y: -64.96 },
        bbox: { y: 0 },
        decompositionStrategy: "bria-ad-delayer",
      },
    });
    expect(outputs[1]).toMatchObject({
      sourceUrl: expect.stringContaining("text_2.svg"),
      layerMetadata: {
        hidden: false,
        pairId: "text_2",
        imageFit: { fit: "contain", positionX: "center", positionY: "center" },
        editable: { kind: "text", text: "RUN" },
        layoutBounds: bbox,
        layerIndex: 1,
      },
    });
    expect(outputs[2]).toMatchObject({
      layerRender: { content: { kind: "text", text: "Cloud-knit trainer • 214 g" } },
      layerMetadata: { description: "Cloud-knit trainer • 214 g" },
    });
    const hiddenPair = parseBriaLayerResult(
      { ...document, layers: [document.layers[1], { ...text, hidden: true }] },
      "svg",
    );
    expect(hiddenPair).toHaveLength(1);
    expect(hiddenPair[0]?.layerMetadata?.hidden).toBe(true);
    expect(() =>
      parseBriaLayerResult({ ...document, layers: [...document.layers, text] }, "font"),
    ).toThrow("Duplicate");
    expect(() =>
      parseBriaLayerResult(
        {
          ...document,
          layers: [{ ...document.layers[1], asset_path: "https://127.0.0.1/private.svg" }],
        },
        "svg",
      ),
    ).toThrow("Untrusted");
    expect(() =>
      parseBriaLayerResult(
        {
          ...document,
          layers: Array.from({ length: 65 }, (_, i) => ({ ...text, id: `text_${i}` })),
        },
        "font",
      ),
    ).toThrow("64");
    expect(() =>
      parseBriaLayerResult(
        { ...document, layers: [{ ...text, text_style: { ...textStyle, font_size_px: -1 } }] },
        "font",
      ),
    ).toThrow();
  });

  it("uses single-attempt submission, encoded queue paths, and real structured results", async () => {
    expect(buildFalBriaLayerizeSubmission(task)).toEqual({
      endpoint: "bria/ad-delayer",
      input: { image_url: "https://img.berryon.ai/ad.png", text_mode: "font" },
    });
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(json({ request_id: "briarequest" }, 202))
      .mockResolvedValueOnce(json({ status: "COMPLETED" }))
      .mockResolvedValueOnce(json(document))
      .mockResolvedValueOnce(json({}));
    const adapter = createFalBriaLayerizeProviderAdapter({ apiKey: "test-key", fetchImpl });
    await expect(adapter.submit({ task, attempt })).resolves.toMatchObject({ kind: "accepted" });
    await expect(adapter.status({ task, attempt })).resolves.toMatchObject({
      kind: "succeeded",
      outputs: expect.arrayContaining([
        expect.objectContaining({
          layerMetadata: expect.objectContaining({ decompositionStrategy: "bria-ad-delayer" }),
        }),
      ]),
    });
    await expect(adapter.cancel({ task, attempt })).resolves.toBe("cancelled");
    expect(fetchImpl.mock.calls.map(([url]) => url)).toEqual([
      "https://queue.fal.run/bria/ad-delayer",
      "https://queue.fal.run/bria/ad-delayer/requests/request%2Fid/status?logs=0",
      "https://queue.fal.run/bria/ad-delayer/requests/request%2Fid",
      "https://queue.fal.run/bria/ad-delayer/requests/request%2Fid/cancel",
    ]);
    const ambiguousFetch = vi.fn().mockRejectedValue(new Error("timeout"));
    await expect(
      createFalBriaLayerizeProviderAdapter({ apiKey: "key", fetchImpl: ambiguousFetch }).submit({
        task,
        attempt,
      }),
    ).rejects.toThrow("transport");
    expect(ambiguousFetch).toHaveBeenCalledTimes(1);
  });

  it("rejects malformed provider data without treating it as a retryable submission", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(json({ status: "COMPLETED" }))
      .mockResolvedValueOnce(json({ images: [] }));
    await expect(
      createFalBriaLayerizeProviderAdapter({ apiKey: "key", fetchImpl }).status({ task, attempt }),
    ).rejects.toThrow("Bria returned invalid layer data");
  });

  it("preserves sanitized content-policy failures from submit, status, and result responses", async () => {
    const policy = { detail: [{ msg: "This request violates the content policy" }] };
    const failure = {
      errorCode: "PROVIDER_CONTENT_POLICY",
      errorMessage: "errors.provider.contentPolicy",
    };

    const submitAdapter = createFalBriaLayerizeProviderAdapter({
      apiKey: "key",
      fetchImpl: vi.fn().mockResolvedValueOnce(json(policy, 422)),
    });
    await expect(submitAdapter.submit({ task, attempt })).resolves.toEqual({
      kind: "rejected",
      retryable: false,
      ...failure,
    });

    const statusAdapter = createFalBriaLayerizeProviderAdapter({
      apiKey: "key",
      fetchImpl: vi.fn().mockResolvedValueOnce(json(policy, 422)),
    });
    await expect(statusAdapter.status({ task, attempt })).resolves.toEqual({
      kind: "failed",
      ...failure,
    });

    const resultAdapter = createFalBriaLayerizeProviderAdapter({
      apiKey: "key",
      fetchImpl: vi
        .fn()
        .mockResolvedValueOnce(json({ status: "COMPLETED" }))
        .mockResolvedValueOnce(json(policy, 422)),
    });
    await expect(resultAdapter.status({ task, attempt })).resolves.toEqual({
      kind: "failed",
      ...failure,
    });
  });
});
