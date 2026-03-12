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

    const prompt = `你是一位专业的影视导演。将以下脚本按场景拆分，每个场景生成一张分镜表。

## 分场规则
1. 按剧本的自然场景/段落/情节单元切分，每个场给一个简短的场景名
2. 每个场景内再拆分镜，每个分镜代表一个独立镜头

## 分镜时长硬性限制
- 每个分镜时长 **不超过 15 秒**
- 如果某段内容超过 15 秒，必须拆成多个分镜

## 每个分镜的字段
- name：简短的分镜名称（中文，2-6 字）
- timeRange：预估时间区间（如 "00:00-00:05"），每个场景内从 00:00 开始
- shotType：景别，从以下选择：close-up / medium / wide / aerial / pov / over-shoulder
- cameraWork：运镜描述（中文，如"推进"、"横移跟拍"、"固定"）
- soundEffect：音效描述（中文，如"环境白噪音"、"脚步声渐近"，无则留空）
- dialogue：台词或旁白（中文原文，无则留空）
- scene：导演讲戏式的画面描述（中文，具体物理动作 + 光影 + 氛围，2-3 句）

## 返回格式
{"scenes":[{"name":"场景名","rows":[{"name":"...","timeRange":"...","shotType":"...","cameraWork":"...","soundEffect":"...","dialogue":"...","scene":"..."},...]},...]}}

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

    type Row = {
      name: string;
      timeRange: string;
      shotType: string;
      cameraWork: string;
      soundEffect: string;
      dialogue: string;
      scene: string;
    };
    type Scene = { name: string; rows: Row[] };

    const scenes: Scene[] = Array.isArray(parsed.scenes)
      ? parsed.scenes
      : // Fallback: if Claude returns flat rows, wrap in a single scene
        Array.isArray(parsed.rows)
        ? [{ name: body.scriptTitle || "场景一", rows: parsed.rows }]
        : [];

    return ok(c, {
      scriptShapeId: body.scriptShapeId,
      scriptTitle: body.scriptTitle,
      scenes,
    });
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : "Storyboard table generation failed";
    return errors.internal(c, errorMessage);
  }
});

export default generateStoryboardTableRoute;
