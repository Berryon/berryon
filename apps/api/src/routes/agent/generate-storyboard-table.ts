/**
 * Generate Storyboard Table Route
 * POST / — Parses a script into storyboard table rows using Claude.
 * Returns plain JSON (no SSE streaming).
 * LLM outputs XML, parsed on server into JSON.
 */

import Anthropic from "@anthropic-ai/sdk";
import { Hono } from "hono";
import { z } from "zod";
import { validateEnv } from "../../env";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";
import { verifyProjectAccess } from "../ai-images/helpers";
import { extractAllTags, getChildText, stripCodeBlock } from "./xml-response-parser";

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

## 分场规则（关键约束）
1. 每个场景（一张分镜表）= 一次视频生成任务，**总时长不超过 15 秒**
2. 如果脚本内容超过 15 秒，必须拆成多个场景（多张表）
3. 按剧本的自然场景/段落/情节单元切分，每个场给一个简短的场景名
4. 每个场景内再拆分镜，每个分镜代表一个独立镜头

## 时间轴规则
- 每个场景的时间轴从 0:00 开始，最后一个镜头的结束时点 ≤ 0:15
- 分镜时点必须**连续衔接**：第一个镜头 0:00-0:05，第二个 0:05-0:08，第三个 0:08-0:12...
- 前一个镜头的结束时点 = 下一个镜头的起始时点，不允许有间隙或重叠

## 返回 XML 格式
<scenes>
  <scene name="场景名">
    <row name="分镜名" timeRange="0:00-0:05" shotType="wide">
      <cameraWork>运镜描述</cameraWork>
      <soundEffect>音效描述</soundEffect>
      <dialogue>台词或旁白</dialogue>
      <visual>导演讲戏式的画面描述</visual>
    </row>
    <row name="下一镜" timeRange="0:05-0:10" shotType="close-up">
      ...
    </row>
    <!-- 该场景总时长 ≤ 0:15 -->
  </scene>
</scenes>

## 字段说明
- name（属性）：简短的分镜名称（中文，2-6 字）
- timeRange（属性）：该分镜在场景时间轴上的起止时点，格式 "M:SS-M:SS"，与前一镜衔接
- shotType（属性）：景别，从以下选择：close-up / medium / wide / aerial / pov / over-shoulder
- cameraWork：运镜描述（中文，如"推进"、"横移跟拍"、"固定"）
- soundEffect：音效描述（中文，如"环境白噪音"、"脚步声渐近"，无则留空）
- dialogue：台词或旁白（中文原文，无则留空）
- visual：导演讲戏式的画面描述（中文，具体物理动作 + 光影 + 氛围，2-3 句）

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

    const xml = stripCodeBlock(rawText);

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

    const sceneTags = extractAllTags(xml, "scene");
    const scenes: Scene[] = sceneTags.map((sceneTag) => {
      const rowTags = extractAllTags(sceneTag.content, "row");
      const rows: Row[] = rowTags.map((rowTag) => ({
        name: rowTag.attrs.name || "",
        timeRange: rowTag.attrs.timeRange || "",
        shotType: rowTag.attrs.shotType || "medium",
        cameraWork: getChildText(rowTag.content, "cameraWork"),
        soundEffect: getChildText(rowTag.content, "soundEffect"),
        dialogue: getChildText(rowTag.content, "dialogue"),
        scene: getChildText(rowTag.content, "visual"),
      }));
      return { name: sceneTag.attrs.name || "未命名场景", rows };
    });

    // Fallback: if no scenes parsed, return empty
    if (scenes.length === 0) {
      return ok(c, {
        scriptShapeId: body.scriptShapeId,
        scriptTitle: body.scriptTitle,
        scenes: [{ name: body.scriptTitle || "场景一", rows: [] }],
      });
    }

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
