/**
 * Extract Assets Route
 * POST / — Uses Claude to analyze a script and extract key visual assets
 * (characters, scenes, props) with generation prompts.
 * Returns plain JSON — image generation happens on the frontend.
 */

import Anthropic from "@anthropic-ai/sdk";
import { Hono } from "hono";
import { jsonrepair } from "jsonrepair";
import { z } from "zod";
import { validateEnv } from "../../env";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";
import { verifyProjectAccess } from "../ai-images/helpers";

const requestSchema = z.object({
  projectId: z.string().min(1),
  scriptShapeId: z.string().optional(),
  scriptContent: z.string().min(1),
  scriptTitle: z.string().optional(),
});

const extractAssetsRoute = new Hono();

extractAssetsRoute.post("/", async (c) => {
  const session = await getSessionOrMock(c);
  if (!session) return errors.unauthorized(c);

  let body: z.infer<typeof requestSchema>;
  try {
    const raw = await c.req.json();
    const result = requestSchema.safeParse(raw);
    if (!result.success) return errors.badRequest(c, "Invalid request body", result.error.issues);
    body = result.data;
  } catch {
    return errors.badRequest(c, "Invalid JSON body");
  }

  const { error } = await verifyProjectAccess(c, body.projectId, session.user.id);
  if (error) return error;

  const env = validateEnv();
  if (!env.ANTHROPIC_API_KEY) {
    return errors.serviceUnavailable(c, "AI agent is not configured");
  }

  try {
    const client = new Anthropic({
      apiKey: env.ANTHROPIC_API_KEY,
      baseURL: env.ANTHROPIC_BASE_URL || "https://api.anthropic.com/v1",
    });

    const prompt = `你是一位专业的影视美术指导。分析以下脚本，提取需要生成的关键视觉素材。

## 提取规则
1. 提取脚本中出现的**主要人物、重要场景、关键道具**
2. 每个素材只提取一次（去重）
3. 人物：提取外貌特征、服装风格、气质
4. 场景：提取环境、光影、氛围
5. 道具/物品：提取外观、材质、用途

## 每个素材的字段
- name：素材名称（中文，2-8 字）
- category：类型，从以下选择：character / scene / prop
- prompt：用于 AI 图片生成的英文描述（详细、具体、画面感强，50-100 词）
  · 人物：描述外貌、表情、服装、姿态、背景，风格化
  · 场景：描述环境细节、光影、色调、氛围
  · 道具：描述外观、材质、特写镜头角度

## 返回格式
{"assets":[{"name":"...","category":"character","prompt":"..."},...]}}

脚本标题：${body.scriptTitle || "未命名"}
脚本内容：
${body.scriptContent}`;

    const message = await client.messages.create({
      model: process.env.ANTHROPIC_MODEL || "claude-sonnet-4-6",
      max_tokens: 4096,
      messages: [{ role: "user", content: prompt }],
    });

    const rawText = message.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");

    const codeBlockMatch = rawText.match(/```(?:json)?\s*([\s\S]*?)```/);
    const textToParse = codeBlockMatch ? codeBlockMatch[1] : rawText;

    const repaired = jsonrepair(textToParse);
    const parsed = JSON.parse(repaired);

    type Asset = { name: string; category: string; prompt: string };
    const assets: Asset[] = Array.isArray(parsed.assets)
      ? parsed.assets
      : Array.isArray(parsed)
        ? parsed
        : [];

    return ok(c, {
      scriptShapeId: body.scriptShapeId,
      assets,
    });
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : "Asset extraction failed";
    return errors.internal(c, errorMessage);
  }
});

export default extractAssetsRoute;
