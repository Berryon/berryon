import { vi } from "vitest";

vi.mock("./r2", () => ({
  uploadToR2: vi.fn(async ({ key, data }) => ({
    key,
    url: `https://img.berryon.art/${key}`,
    size: data.length,
  })),
}));

import { describe, expect, it } from "vitest";
import {
  buildLayerAgentResponsesBody,
  DEFAULT_LAYER_AGENT_PROMPTS,
  parseLayerAgentResponse,
  runLayerAgentLab,
} from "./apimart-layer-agent-lab";
import type { ProviderFetch } from "./apimart-provider-http";

describe("APIMart GPT-5.6 layer agent lab", () => {
  it("builds a multimodal Responses request with the image generation tool", () => {
    const body = buildLayerAgentResponsesBody({
      apiKey: "secret",
      model: "gpt-5.6-luna",
      strategy: "separate-calls",
      imageUrl: "https://img.example/source.png",
      prompt: DEFAULT_LAYER_AGENT_PROMPTS["separate-calls"],
    });

    expect(body).toMatchObject({
      model: "gpt-5.6-luna",
      input: [
        {
          role: "user",
          content: [
            { type: "input_text" },
            { type: "input_image", image_url: "https://img.example/source.png" },
          ],
        },
      ],
      tools: [{ type: "image_generation", action: "auto", output_format: "png" }],
    });
  });

  it("extracts every image call without exposing raw response base64 elsewhere", () => {
    const parsed = parseLayerAgentResponse(
      {
        id: "resp-1",
        status: "completed",
        output: [
          {
            id: "ig-1",
            type: "image_generation_call",
            status: "completed",
            revised_prompt: "background",
            result: "YWJj",
          },
          {
            id: "ig-2",
            type: "image_generation_call",
            status: "completed",
            revised_prompt: "object",
            result: "ZGVm",
          },
          {
            type: "message",
            status: "completed",
            content: [{ type: "output_text", text: "Finished two layers." }],
          },
        ],
        usage: { total_tokens: 123 },
      },
      { model: "gpt-5.6-terra", strategy: "separate-calls", durationMs: 321 },
    );

    expect(parsed.images).toEqual([
      {
        id: "ig-1",
        dataUrl: "data:image/png;base64,YWJj",
        revisedPrompt: "background",
        status: "completed",
        base64Chars: 4,
      },
      {
        id: "ig-2",
        dataUrl: "data:image/png;base64,ZGVm",
        revisedPrompt: "object",
        status: "completed",
        base64Chars: 4,
      },
    ]);
    expect(parsed.messages).toEqual(["Finished two layers."]);
    expect(parsed.outputItems.map((item) => item.type)).toEqual([
      "image_generation_call",
      "image_generation_call",
      "message",
    ]);
  });

  it("posts through the injected provider transport", async () => {
    let requestBody: unknown;
    const fetch: ProviderFetch = async (_url, init) => {
      requestBody = JSON.parse(String(init?.body));
      return new Response(
        JSON.stringify({
          id: "resp-live-shape",
          status: "completed",
          output: [
            {
              id: "ig-live",
              type: "image_generation_call",
              status: "completed",
              result: "cG5n",
            },
          ],
        }),
      );
    };

    const result = await runLayerAgentLab({
      apiKey: "secret",
      model: "gpt-5.6-luna",
      strategy: "sprite-sheet",
      imageUrl: "https://img.example/source.png",
      prompt: DEFAULT_LAYER_AGENT_PROMPTS["sprite-sheet"],
      fetch,
    });

    expect(requestBody).toMatchObject({ model: "gpt-5.6-luna" });
    expect(result.images).toHaveLength(1);
  });
});
