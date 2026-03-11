/**
 * Generate Storyboard Table Route
 * POST / — Parses a script into storyboard table rows using Claude.
 * Returns plain JSON (no SSE streaming).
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

const generateStoryboardTableRoute = new Hono();

generateStoryboardTableRoute.post("/", async (c) => {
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

    const prompt = `你是一位专业的影视导演。将以下脚本解析为分镜表格数据。

对每个场景或段落，提取以下字段：
- name：简短的分镜名称（中文，2-6 字）
- timeRange：预估时间区间（如 "00:00-00:05"）
- shotType：景别，从以下选择：close-up / medium / wide / aerial / pov / over-shoulder
- cameraWork：运镜描述（中文，如"推进"、"横移跟拍"、"固定"）
- soundEffect：音效描述（中文，如"环境白噪音"、"脚步声渐近"，无则留空）
- dialogue：台词或旁白（中文原文，无则留空）
- scene：导演讲戏式的画面描述（中文，具体物理动作 + 光影 + 氛围，2-3 句）

返回 JSON 格式：{"rows":[{"name":"...","timeRange":"...","shotType":"...","cameraWork":"...","soundEffect":"...","dialogue":"...","scene":"..."},...]}}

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

    // Extract JSON from markdown code blocks if present
    const codeBlockMatch = rawText.match(/```(?:json)?\s*([\s\S]*?)```/);
    const textToParse = codeBlockMatch ? codeBlockMatch[1] : rawText;

    const repaired = jsonrepair(textToParse);
    const parsed = JSON.parse(repaired);
    const rows: Array<{
      name: string;
      timeRange: string;
      shotType: string;
      cameraWork: string;
      soundEffect: string;
      dialogue: string;
      scene: string;
    }> = Array.isArray(parsed.rows) ? parsed.rows : Array.isArray(parsed) ? parsed : [];

    return ok(c, {
      scriptShapeId: body.scriptShapeId,
      scriptTitle: body.scriptTitle,
      rows,
    });
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : "Storyboard table generation failed";
    return errors.internal(c, errorMessage);
  }
});

export default generateStoryboardTableRoute;
