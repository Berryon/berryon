import { describe, expect, it } from "vitest";

import { buildEditTextLabPrompt, editTextLabImage } from "./model";

describe("Edit Text Lab GPT Image 2 adapter", () => {
  it("builds the deterministic exact-replacement prompt", () => {
    expect(buildEditTextLabPrompt("CALM SERUM", "GLOW SERUM")).toBe(
      "Edit only the area indicated by the mask. Replace the exact visible text CALM SERUM with GLOW SERUM. Render exactly GLOW SERUM with no added words or quotation marks. Match the existing typography, perspective, color, lighting, and material. Do not alter or rewrite other text.",
    );
  });

  it("uses the fixed native-mask input, downloads the first PNG output, and reports ID/duration", async () => {
    const calls: Array<{ endpoint: string; options: unknown }> = [];
    const output = Buffer.from("generated-png");
    const result = await editTextLabImage(
      {
        sourceUrl: "https://img.example/source.png",
        maskUrl: "https://img.example/mask.png",
        width: 1536,
        height: 1024,
        sourceText: "$49",
        replacementText: "$39",
      },
      {
        subscribe: async (endpoint, options) => {
          calls.push({ endpoint, options });
          return {
            requestId: "fal-edit-456",
            data: {
              images: [
                { url: "https://fal.example/first.png" },
                { url: "https://fal.example/second.png" },
              ],
            },
          };
        },
        download: async (url, label) => {
          expect(url).toBe("https://fal.example/first.png");
          expect(label).toBe("edit-text-lab:gpt-image-2");
          return output;
        },
        clock: (() => {
          let now = 2000;
          return () => {
            now += 150;
            return now;
          };
        })(),
      },
    );

    expect(calls).toEqual([
      {
        endpoint: "openai/gpt-image-2/edit",
        options: {
          input: {
            prompt: expect.any(String),
            image_urls: ["https://img.example/source.png"],
            mask_url: "https://img.example/mask.png",
            image_size: { width: 1536, height: 1024 },
            quality: "high",
            num_images: 1,
            output_format: "png",
          },
        },
      },
    ]);
    const input = calls[0].options as { input: Record<string, unknown> };
    expect(input.input.prompt).toBe(buildEditTextLabPrompt("$49", "$39"));
    expect(input.input).not.toHaveProperty("api_key");
    expect(input.input).not.toHaveProperty("openai_api_key");
    expect(result).toEqual({
      imageData: output,
      outputUrl: "https://fal.example/first.png",
      providerRequestId: "fal-edit-456",
      durationMs: 150,
    });
  });

  it("rejects an edit response without an image URL", async () => {
    await expect(
      editTextLabImage(
        {
          sourceUrl: "https://img.example/source.png",
          maskUrl: "https://img.example/mask.png",
          width: 1024,
          height: 1024,
          sourceText: "old",
          replacementText: "new",
        },
        { subscribe: async () => ({ requestId: "empty", data: { images: [] } }) },
      ),
    ).rejects.toThrow();
  });

  it("rejects a failed output download without decoding its body", async () => {
    let arrayBufferCalled = false;

    await expect(
      editTextLabImage(
        {
          sourceUrl: "https://img.example/source.png",
          maskUrl: "https://img.example/mask.png",
          width: 1024,
          height: 1024,
          sourceText: "old",
          replacementText: "new",
        },
        {
          subscribe: async () => ({
            requestId: "download-failed",
            data: { images: [{ url: "https://fal.example/failed.png" }] },
          }),
          download: async () => ({
            ok: false,
            status: 502,
            arrayBuffer: async () => {
              arrayBufferCalled = true;
              return new ArrayBuffer(0);
            },
          }),
        },
      ),
    ).rejects.toThrow("GPT Image 2 output download failed: HTTP 502");
    expect(arrayBufferCalled).toBe(false);
  });
});
