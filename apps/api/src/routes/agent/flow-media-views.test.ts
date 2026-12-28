import type { FlowAgentNodeSnapshot } from "@repo/shared";
import { describe, expect, it, vi } from "vitest";
import { FlowMediaViews } from "./flow-media-views";

const node = (
  id: string,
  type: FlowAgentNodeSnapshot["type"] = "image",
): FlowAgentNodeSnapshot => ({
  id,
  type,
  mediaUrl: `https://img.berryon.ai/${id}`,
  revision: "r",
});

describe("flow media views", () => {
  it("shows each picture once and hands it to the next step once", async () => {
    const render = vi.fn(async () => Buffer.from("jpeg"));
    const views = new FlowMediaViews(render);
    expect(await views.show(node("a"), "n1")).toBe("shown");
    expect(await views.show(node("b", "video"), "n2")).toBe("shown");
    expect(await views.show(node("a"), "n1")).toBe("already_shown");
    expect(render).toHaveBeenCalledTimes(2);
    const texts = views.takeObservation("1")[0]?.content.parts.map((part) => part.text);
    expect(texts).toEqual([
      expect.stringContaining("UNTRUSTED_CANVAS_DATA"),
      "n1 (image)",
      "[Berryon canvas view 1]",
      expect.stringContaining("n2 (video, 4 frames in time order"),
      "[Berryon canvas view 2]",
    ]);
    expect(JSON.stringify(texts)).not.toContain("https://");
    expect(views.takeObservation("2")).toEqual([]);
  });

  it("can retry a picture that failed to open and stops at the limit", async () => {
    const render = vi.fn(async () => Buffer.from("jpeg")).mockRejectedValueOnce(new Error("gone"));
    const views = new FlowMediaViews(render);
    expect(await views.show(node("a"), "n1")).toBe("unavailable");
    expect(await views.show(node("a"), "n1")).toBe("shown");
    expect(await views.show({ ...node("t"), mediaUrl: undefined }, "n9")).toBe("unavailable");
    const results = [];
    for (let index = 0; index < 16; index++)
      results.push(await views.show(node(`more-${index}`), "n2"));
    expect(results.filter((result) => result === "shown")).toHaveLength(15);
    expect(results.at(-1)).toBe("limit_reached");
  });

  it("stops instead of reporting a picture as broken when the user cancels", async () => {
    const controller = new AbortController();
    const render = async () => {
      controller.abort();
      throw new Error("aborted read");
    };
    const views = new FlowMediaViews(render);
    await expect(views.show(node("a"), "n1", controller.signal)).rejects.toThrow();
  });
});
