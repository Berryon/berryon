import type { AgentComposerPin, AgentContextInput, AgentMessageSegment } from "@repo/shared";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { type ImagePinDeps, ImagePinError, prepareMessagePins } from "./image-pins";
import { renderPinLocatorViews } from "./pin-locator";
import { appendPinnedEditLocations } from "./pin-prompt";
import { buildMessages } from "./prompt-messages";
import { normalizeUserMessage } from "./user-message-content";

vi.mock("../../db", () => ({ db: {} }));
vi.mock("../../lib/r2", () => ({ readR2Bytes: vi.fn() }));

const ORIGINAL = "https://cdn.berryon.ai/projects/project/images/original.png";
const ORIGINAL_KEY = "projects/project/images/original.png";
const canvas = (url = ORIGINAL): AgentContextInput => ({
  shapes: [
    { id: "shape:poster", type: "image", x: 0, y: 0, w: 400, h: 500, props: { assetUrl: url } },
  ],
  selectedShapeIds: [],
  viewportBounds: { x: 0, y: 0, w: 1000, h: 800 },
});
const pin = (number: number, x: number, y: number, note?: string): AgentComposerPin => ({
  id: `pin-${number}`,
  number,
  image: { url: ORIGINAL, shapeId: "shape:poster", label: "山间海报" },
  x,
  y,
  ...(note ? { note } : {}),
});

function deps(overrides: Partial<ImagePinDeps> = {}): ImagePinDeps {
  return {
    accessibleKeys: async (_userId, keys) => new Set(keys),
    readBytes: async () => Buffer.from("original-bytes"),
    render: async (_bytes, markers) => ({
      width: 1600,
      height: 2000,
      locatorDataUrl: `data:image/jpeg;base64,${markers.map((m) => m.number).join("")}`,
      details: markers.map((marker) => ({
        number: marker.number,
        dataUrl: `data:image/jpeg;base64,detail${marker.number}`,
      })),
    }),
    ...overrides,
  };
}

async function prepareCurrent(
  pins: AgentComposerPin[],
  text: string,
  options = deps(),
  canvasContext = canvas(),
) {
  const normalized = normalizeUserMessage({
    content: [
      { type: "text", content: text },
      { type: "pins", items: pins },
    ],
    canvasContext,
  });
  const prepared = await prepareMessagePins(
    {
      userId: "user",
      currentPins: normalized.pins,
      persistedContent: normalized.persistedContent,
      chatHistory: [],
      canvasContext,
    },
    options,
  );
  return { normalized, prepared };
}

function blockTexts(content: ReturnType<typeof buildMessages>[number]["content"]): string[] {
  return typeof content === "string"
    ? [content]
    : content.map((block) => (block.type === "text" ? block.text : `<image ${block.url}>`));
}

describe("image pins on Agent messages", () => {
  it("persists a single pin with its verified resource version and the clean original reference", async () => {
    const { normalized, prepared } = await prepareCurrent(
      [pin(1, 0.1626, 0.6668, "小枝换成红樱桃")],
      "杯子、字和台面都保留。",
    );
    expect(normalized.message).toBe("杯子、字和台面都保留。\n[Pin 1] 小枝换成红樱桃");
    expect(normalized.referenceImages).toEqual([ORIGINAL]);
    const persistedPins = prepared.persistedContent.find((segment) => segment.type === "pins");
    expect(persistedPins).toMatchObject({
      items: [
        {
          number: 1,
          x: 0.1626,
          y: 0.6668,
          note: "小枝换成红樱桃",
          source: { resourceKey: ORIGINAL_KEY, width: 1600, height: 2000 },
        },
      ],
    });
    expect(prepared.persistedContent).toContainEqual({
      type: "references",
      items: [
        {
          id: "composer:canvas-shape:poster",
          source: "attached",
          mediaType: "image",
          url: ORIGINAL,
          label: "山间海报",
          shapeId: "shape:poster",
        },
      ],
    });

    const [current] = buildMessages([], normalized.message, canvas(), {
      currentContent: prepared.persistedContent,
      pinContext: prepared.prompt,
    });
    const texts = blockTexts(current.content);
    const joined = texts.join("\n");
    expect(joined).toContain(
      'Pin 1: x=0.1626, y=0.6668 -> source pixel (260, 1334); instruction: "小枝换成红樱桃"',
    );
    expect(joined).toContain('Pinned image id="composer:canvas-shape:poster"');
    // The clean original is sent once, before the locator copy and the close-up.
    expect(texts.filter((text) => text === `<image ${ORIGINAL}>`)).toHaveLength(1);
    expect(texts.indexOf(`<image ${ORIGINAL}>`)).toBeLessThan(
      texts.indexOf("<image data:image/jpeg;base64,1>"),
    );
    expect(texts).toContain("<image data:image/jpeg;base64,detail1>");
    expect(joined).toMatch(/ask exactly one ask_user question with kind=text/);
  });

  it("keeps two pins in one message bound to their own instructions", async () => {
    const { normalized, prepared } = await prepareCurrent(
      [pin(1, 0.4999, 0.6999, "杯身换宝蓝"), pin(2, 0.4999, 0.0449, "山形换成朱红色的圆")],
      "再从原版做一个方向，一起改在一张里。",
    );
    const [current] = buildMessages([], normalized.message, canvas(), {
      currentContent: prepared.persistedContent,
      pinContext: prepared.prompt,
    });
    const joined = blockTexts(current.content).join("\n");
    expect(joined).toContain(
      'Pin 1: x=0.4999, y=0.6999 -> source pixel (800, 1400); instruction: "杯身换宝蓝"',
    );
    expect(joined).toContain(
      'Pin 2: x=0.4999, y=0.0449 -> source pixel (800, 90); instruction: "山形换成朱红色的圆"',
    );
    expect(joined).toContain("<image data:image/jpeg;base64,12>");

    const editPrompt = appendPinnedEditLocations(
      "Recolor two objects.",
      { url: ORIGINAL, shapeId: "shape:poster" },
      prepared.runtime,
    );
    expect(editPrompt).toContain("Pinned edit locations on input image 1 (1600x2000 px)");
    expect(editPrompt).toContain(
      "1. 50.0% from the left, 70.0% from the top (pixel 800,1400): 杯身换宝蓝",
    );
    expect(editPrompt).toContain(
      "2. 50.0% from the left, 4.5% from the top (pixel 800,90): 山形换成朱红色的圆",
    );
    // Pins never leak onto an unrelated input image.
    expect(
      appendPinnedEditLocations(
        "Use a style",
        { url: "https://cdn.berryon.ai/projects/project/images/other.png", shapeId: "shape:other" },
        prepared.runtime,
      ),
    ).toBe("Use a style");
  });

  it("carries the previous pin set into a follow-up turn and its history", async () => {
    const first = await prepareCurrent(
      [pin(1, 0.282887, 0.713623, "换成红樱桃")],
      "把这里改成蓝色。",
    );
    const history = [
      { role: "user" as const, content: first.prepared.persistedContent },
      {
        role: "assistant" as const,
        content: [{ type: "text", content: "你点的是杯子、小枝，还是两者之间的空桌面？" }],
      } satisfies { role: "assistant"; content: AgentMessageSegment[] },
    ];
    const followUp = normalizeUserMessage({
      content: [{ type: "text", content: "就是两样东西中间的空桌面，在我点的地方画一个蓝圆点。" }],
      canvasContext: canvas(),
    });
    const prepared = await prepareMessagePins(
      {
        userId: "user",
        persistedContent: followUp.persistedContent,
        chatHistory: history,
        canvasContext: canvas(),
      },
      deps(),
    );
    expect(prepared.runtime).toMatchObject({ carried: true, pins: [{ x: 0.282887 }] });
    const messages = buildMessages(history, followUp.message, canvas(), {
      currentContent: followUp.persistedContent,
      pinContext: prepared.prompt,
    });
    expect(messages[0].content).toContain("[User image pins]");
    expect(messages[0].content).toContain("source pixel (453, 1427)");
    const current = blockTexts(messages.at(-1)!.content).join("\n");
    expect(current).toContain("Image pins from the designer's earlier message");
    expect(current).toContain("x=0.2829, y=0.7136 -> source pixel (453, 1427)");
    expect(current).not.toContain("换成红樱桃");
    expect(prepared.runtime?.pins[0].note).toBeUndefined();
    // The clean original is attached again because this turn has no reference of its own.
    expect(current).toContain(`<image ${ORIGINAL}>`);

    const replaced = await prepareMessagePins(
      {
        userId: "user",
        persistedContent: followUp.persistedContent,
        chatHistory: history,
        canvasContext: canvas(),
      },
      deps({ readBytes: async () => Buffer.from("edited-in-place") }),
    );
    expect(replaced.prompt).toBeUndefined();

    const stale = [
      ...history,
      ...[1, 2, 3].flatMap(() => [
        { role: "user" as const, content: "next" },
        { role: "assistant" as const, content: "ok" },
      ]),
    ];
    expect(
      (
        await prepareMessagePins(
          {
            userId: "user",
            persistedContent: followUp.persistedContent,
            chatHistory: stale,
            canvasContext: canvas(),
          },
          deps(),
        )
      ).prompt,
    ).toBeUndefined();
  });

  it("keeps each locator, reference ID and generation instruction on the right canvas instance", async () => {
    const canvasContext = canvas();
    canvasContext.shapes.push({ ...canvasContext.shapes[0], id: "shape:copy" });
    const first = pin(1, 0.2, 0.3, "red cherries");
    const second = pin(2, 0.8, 0.7, "blue circle");
    second.image.shapeId = "shape:copy";
    const { normalized, prepared } = await prepareCurrent(
      [first, second],
      "Edit both",
      deps(),
      canvasContext,
    );
    const [message] = buildMessages([], normalized.message, canvasContext, {
      currentContent: prepared.persistedContent,
      pinContext: prepared.prompt,
    });
    const headings = blockTexts(message.content).filter((line) => line.startsWith("Pinned image"));
    expect(headings).toHaveLength(2);
    expect(headings[0]).toContain('id="composer:canvas-shape:poster"');
    expect(headings[0]).toContain("red cherries");
    expect(headings[0]).not.toContain("blue circle");
    expect(headings[1]).toContain('id="shape:copy"');
    expect(headings[1]).toContain("blue circle");
    expect(headings[1]).not.toContain("red cherries");
    const compiled = appendPinnedEditLocations("Edit the copy", second.image, prepared.runtime);
    expect(compiled).toContain("blue circle");
    expect(compiled).not.toContain("red cherries");
  });

  it.each([
    "Edit the title; leave that area unchanged.",
    "Change the title but leave the pinned spot untouched.",
    "改一下标题，之前标记的地方保持原样。",
  ])("does not reopen an old edit for %s", async (text) => {
    const { prepared } = await prepareCurrent([pin(1, 0.2, 0.3, "red cherries")], "Edit");
    const readBytes = vi.fn();
    const next = await prepareMessagePins(
      {
        userId: "user",
        persistedContent: [{ type: "text", content: text }],
        chatHistory: [{ role: "user", content: prepared.persistedContent }],
        canvasContext: canvas(),
      },
      deps({ readBytes }),
    );
    expect(next.prompt).toBeUndefined();
    expect(next.runtime).toBeUndefined();
    expect(readBytes).not.toHaveBeenCalled();
  });

  it("rejects pins on images the user cannot access or that changed on the canvas", async () => {
    await expect(
      prepareCurrent(
        [pin(1, 0.5, 0.5, "x")],
        "改这里",
        deps({ accessibleKeys: async () => new Set() }),
      ),
    ).rejects.toMatchObject({ status: 403, code: "PIN_IMAGE_FORBIDDEN" });

    const normalized = normalizeUserMessage({
      content: [{ type: "pins", items: [pin(1, 0.5, 0.5, "x")] }],
      canvasContext: canvas(),
    });
    await expect(
      prepareMessagePins(
        {
          userId: "user",
          currentPins: normalized.pins,
          persistedContent: normalized.persistedContent,
          chatHistory: [],
          canvasContext: canvas("https://cdn.berryon.ai/projects/project/images/edited.png"),
        },
        deps(),
      ),
    ).rejects.toBeInstanceOf(ImagePinError);
  });

  it("can crop a detail at the edge of an image narrower than 16 pixels", async () => {
    const original = await sharp({
      create: { width: 8, height: 64, channels: 3, background: "white" },
    })
      .png()
      .toBuffer();
    const { details } = await renderPinLocatorViews(original, [{ number: 1, x: 1, y: 0 }]);
    expect(details).toEqual([
      { number: 1, dataUrl: expect.stringMatching(/^data:image\/jpeg;base64,/) },
    ]);
  });

  it("draws markers only on the locator copy, at the pinned upright pixel", async () => {
    // A rotated EXIF source: stored 40x20, displayed upright as 20x40.
    const stored = await sharp({
      create: { width: 40, height: 20, channels: 3, background: "#808080" },
    })
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toBuffer();
    const views = await renderPinLocatorViews(stored, [{ number: 1, x: 0.5, y: 0.25 }]);
    expect({ width: views.width, height: views.height }).toEqual({ width: 20, height: 40 });
    const locator = sharp(Buffer.from(views.locatorDataUrl.split(",")[1], "base64"));
    expect(await locator.metadata()).toMatchObject({ width: 20, height: 40 });
    expect(views.details).toHaveLength(1);
    // The clean source bytes are untouched.
    const { data } = await sharp(stored).raw().toBuffer({ resolveWithObject: true });
    expect(new Set(data)).toEqual(new Set([128]));
  });
});
