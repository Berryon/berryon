/**
 * Expand Script Route
 * POST / — Takes a brief story outline and expands it into a full screenplay.
 */

import Anthropic from "@anthropic-ai/sdk";
import { Hono } from "hono";
import { z } from "zod";
import { validateEnv } from "../../env";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";
import { verifyProjectAccess } from "../ai-images/helpers";

const expandScriptRequestSchema = z.object({
  projectId: z.string().min(1),
  scriptContent: z.string().min(1),
  scriptTitle: z.string().optional(),
});

const expandScriptRoute = new Hono();

expandScriptRoute.post("/", async (c) => {
  const session = await getSessionOrMock(c);
  if (!session) return errors.unauthorized(c);

  let body: z.infer<typeof expandScriptRequestSchema>;
  try {
    const raw = await c.req.json();
    const result = expandScriptRequestSchema.safeParse(raw);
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

    const prompt = `你是一位资深编剧和故事创作者。请将以下故事大纲/概要扩写成一个完整的、细节丰富的故事脚本。

要求：
1. 保留原文的核心情节和人物
2. 补充场景描写：环境、氛围、光影、天气
3. 补充人物动作细节：表情、肢体语言、习惯性动作
4. 补充对话：让角色用符合其性格的方式说话
5. 补充内心活动和情绪转变
6. 添加过渡段落，让场景之间衔接流畅
7. 适当的节奏控制：紧张场景用短句，抒情场景用长句
8. 保持中文写作，文风统一

输出格式：直接输出扩写后的完整故事脚本文本，不要任何额外解释或标注。使用 Markdown 格式（标题、加粗、分隔线等）来组织结构。

${body.scriptTitle ? `标题：${body.scriptTitle}\n` : ""}
原文：
${body.scriptContent}`;

    const message = await client.messages.create({
      model: process.env.ANTHROPIC_MODEL || "claude-sonnet-4-6",
      max_tokens: 8192,
      messages: [{ role: "user", content: prompt }],
    });

    const expandedText = message.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");

    return ok(c, { expandedScript: expandedText });
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : "Script expansion failed";
    return errors.internal(c, errorMessage);
  }
});

export default expandScriptRoute;
