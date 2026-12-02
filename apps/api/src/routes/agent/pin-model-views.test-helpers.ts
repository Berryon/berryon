import { publicMediaAssets } from "@repo/shared";
import type { AgentTextMessage } from "../../lib/agent-model/types";
import { resolveImagePins } from "./image-pins";
import { buildPinContextBlocks } from "./pin-prompt";

export async function pinnedModelInput(userId: string) {
  const url = publicMediaAssets["/background-remover/portrait-original.webp"].url;
  const canvasContext = {
    shapes: [],
    selectedShapeIds: [],
    viewportBounds: { x: 0, y: 0, w: 100, h: 100 },
  };
  const bytes = ["numbered locator", "close-up view"].map((label) =>
    Buffer.from(label).toString("base64"),
  );
  const dataUrl = (base64: string) => `data:image/jpeg;base64,${base64}`;
  const deps = {
    accessibleKeys: async (owner: string, keys: readonly string[]) =>
      new Set(owner === userId ? keys : []),
    readBytes: async () => Buffer.from("immutable-pixels"),
    render: async () => ({
      width: 640,
      height: 480,
      locatorDataUrl: dataUrl(bytes[0]),
      details: [{ number: 1, dataUrl: dataUrl(bytes[1]) }],
    }),
  };
  const { pins, images } = await resolveImagePins(
    {
      userId,
      pins: [{ id: "p1", number: 1, x: 0.2, y: 0.4, image: { url } }],
    },
    deps,
  );
  const initialMessages: AgentTextMessage[] = [
    {
      role: "user",
      content: buildPinContextBlocks({ carried: false, pins, images }, new Set()),
    },
  ];
  return { url, deps, pins, images, initialMessages, canvasContext, bytes };
}
