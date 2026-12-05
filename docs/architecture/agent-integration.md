# Berryon AI Agent 集成 — 技术架构文档

> **状态：历史方案，不是当前实现的真相源。** 本文保留了早期 Vercel AI SDK /
> `streamObject()` 设计的背景。当前生产架构、模型适配边界和 Agent 数据流以
> [`docs/architecture.md`](../architecture.md#agent-system) 为准。

## 1. 产品定位与核心理念

### 从"AI 工具"到"AI 助手"

Berryon 要从"用户填表 → AI 出图"的工具模式，转变为"用户对话 → AI 理解画布 → AI 执行操作"的助手模式。

**核心理念**：画布就是 AI 的上下文窗口。画布上的所有元素（角色卡、图片、视频、文字注释）都是 AI 能看到、理解、操作的对象。用户通过自然语言与 AI 协作。

### tldraw Agent 模板的启示

tldraw 官方 Agent 模板提供了优秀的架构模式：
- **PromptPartUtil**（感知）：让 AI "看到"画布上的内容
- **AgentActionUtil**（执行）：让 AI "操作"画布
- **Mode 系统**：定义 AI 在不同状态下能做什么
- **坐标偏移/四舍五入**：减少 LLM token 消耗
- **流式 JSON 解析**：实时展示 AI 操作

**我们不直接 fork**，原因：
1. 它是 Cloudflare Worker 架构，我们是 Hono + Node.js
2. 它是画图 Agent（创建几何图形），我们是 AI 影像生成 Agent
3. 它是 template（一次性拷贝），不是 library（可升级）

**我们借鉴其架构思想，用 Berryon 的技术栈重新实现。**

---

## 2. 系统架构总览

```
┌──────────────────────────────────────────────────────────────────┐
│                        Frontend (React + tldraw)                 │
│                                                                  │
│  ┌──────────┐  ┌───────────────┐  ┌───────────────────────────┐ │
│  │ ChatPanel │  │ AgentOverlay  │  │ tldraw Canvas             │ │
│  │ (对话面板) │  │ (Agent状态指示)│  │ (画布 + 所有 Shape)       │ │
│  └─────┬─────┘  └───────────────┘  └───────────────────────────┘ │
│        │                                                         │
│  ┌─────▼─────────────────────────────────────────────────────┐   │
│  │ AgentClient (前端 Agent 引擎)                               │  │
│  │                                                             │  │
│  │  ┌──────────────┐  ┌──────────────┐  ┌────────────────┐   │  │
│  │  │ PartBuilder  │  │ ActionRunner │  │ StreamHandler  │   │  │
│  │  │ (构建上下文)  │  │ (执行操作)    │  │ (处理SSE流)    │   │  │
│  │  └──────────────┘  └──────────────┘  └────────────────┘   │  │
│  └─────┬─────────────────────────────────────────────────────┘   │
│        │ SSE (Server-Sent Events)                                │
└────────┼─────────────────────────────────────────────────────────┘
         │
    ┌────▼────────────────────────────────────────────────────────┐
    │                    Backend (Hono + Node.js)                  │
    │                                                              │
    │  ┌─────────────────────────────────────────────────────┐    │
    │  │ POST /api/agent/chat  (SSE Streaming Endpoint)       │    │
    │  │                                                       │    │
    │  │  ┌───────────────┐  ┌──────────────┐                │    │
    │  │  │ PromptBuilder │  │ ActionSchema │                │    │
    │  │  │ (组装system    │  │ (定义可用操作) │               │    │
    │  │  │  prompt)       │  │              │                │    │
    │  │  └───────┬───────┘  └──────┬───────┘                │    │
    │  │          │                  │                         │    │
    │  │  ┌───────▼──────────────────▼───────┐                │    │
    │  │  │ Vercel AI SDK streamObject()     │                │    │
    │  │  │ → Claude / Gemini / GPT          │                │    │
    │  │  └──────────────┬───────────────────┘                │    │
    │  │                 │ streaming actions                   │    │
    │  │  ┌──────────────▼───────────────────┐                │    │
    │  │  │ ActionExecutor                   │                │    │
    │  │  │ (服务端执行耗时操作: 生图/生视频)  │                │    │
    │  │  │ → CompositeAIService             │                │    │
    │  │  │ → R2 upload                      │                │    │
    │  │  │ → Credit deduction               │                │    │
    │  │  └──────────────────────────────────┘                │    │
    │  └─────────────────────────────────────────────────────┘    │
    └─────────────────────────────────────────────────────────────┘
```

---

## 3. 核心架构概念

### 3.1 PromptPart（感知系统）

PromptPart 定义 AI 能"看到"画布上的什么信息。每个 Part 将画布内容序列化为 LLM 可理解的文本或图片。

```typescript
// apps/web/src/lib/agent/parts/types.ts
interface PromptPart {
  type: string;
  priority: number; // 数字越小优先级越高
  build(context: AgentContext): PromptPartContent;
}

interface PromptPartContent {
  role: "system" | "user";
  content: string | Array<TextContent | ImageContent>;
}

interface AgentContext {
  editor: Editor;           // tldraw editor instance
  viewport: Box;            // 当前可视区域
  selectedShapeIds: string[];
  chatHistory: ChatMessage[];
}
```

**Phase 1 的 PromptParts**：

| Part | 优先级 | 描述 |
|------|--------|------|
| `ViewportShapesPart` | 10 | 可视区域内所有 shape 的摘要列表 |
| `CharacterCardsPart` | 20 | 画布上所有角色卡的详细内容 |
| `SelectedShapesPart` | 30 | 当前选中的 shape 的详细属性 |
| `PeripheralShapesPart` | 40 | 可视区域外的 shape 统计 |
| `CanvasScreenshotPart` | 50 | 当前画布截图（Phase 2，按需发送） |

### 3.2 AgentAction（执行系统）

AgentAction 定义 AI 能"做"什么操作。每个 Action 有 JSON Schema（供 LLM structured output）和执行逻辑。

```typescript
// apps/web/src/lib/agent/actions/types.ts
interface AgentAction {
  type: string;
  description: string;
  schema: z.ZodSchema;
  execute(params: unknown, context: ActionContext): Promise<ActionResult>;
}

interface ActionContext {
  editor: Editor;
  projectId: string;
  addChatMessage: (msg: ChatMessage) => void;
}

interface ActionResult {
  success: boolean;
  message?: string;
  shapeId?: string;
}
```

**Phase 1 的 AgentActions**：

| Action | 描述 | 执行位置 |
|--------|------|---------|
| `MessageAction` | AI 回复文本消息 | 客户端（直接显示） |
| `GenerateImageAction` | 生成图片并放到画布上 | **服务端**（AI → R2 → credits） |
| `CreateCharacterCardAction` | 创建角色卡 | 客户端（editor.createShape） |
| `UpdateCharacterCardAction` | 修改角色卡属性 | 客户端（editor.updateShape） |
| `MoveShapeAction` | 移动 shape | 客户端 |
| `DeleteShapeAction` | 删除 shape | 客户端 |
| `SelectShapeAction` | 选中 shape | 客户端 |

### 3.3 Action 的双轨执行模型

```
LLM 返回 actions JSON
        │
        ├── 客户端 actions（即时执行）
        │   ├── MessageAction       → 显示消息
        │   ├── CreateCharacterCard → editor.createShape()
        │   ├── MoveShapeAction     → editor.updateShape()
        │   ├── DeleteShapeAction   → editor.deleteShape()
        │   └── SelectShapeAction   → editor.select()
        │
        └── 服务端 actions（后端执行后返回结果）
            └── GenerateImageAction
                  1. 后端 SSE 发送 action 通知 → 客户端创建 placeholder
                  2. 后端调用 CompositeAIService.generateImage()
                  3. 后端上传 R2，扣除 credits
                  4. 后端 SSE 发送 action_result → 客户端替换 placeholder
```

---

## 4. SSE 流式通信协议

### 4.1 为什么选 SSE

Agent 场景的通信模式：客户端发一条消息 → 服务端流式返回多个 actions。SSE 是最适合的方案（简单、自动重连、HTTP 兼容）。

### 4.2 SSE 事件协议

```typescript
type SSEEvent =
  | { type: "thinking"; content: string }
  | { type: "action"; action: AgentActionPayload }
  | { type: "action_result"; actionId: string; result: ActionResult }
  | { type: "error"; message: string; code?: string }
  | { type: "done" }
```

SSE 格式示例：
```
event: action
data: {"type":"action","action":{"_type":"message","text":"我看到画布上有一个角色卡和两张图片。"}}

event: action
data: {"type":"action","action":{"_type":"generate_image","prompt":"a girl in sunset","aspectRatio":"16:9","position":{"x":500,"y":200}}}

event: action_result
data: {"type":"action_result","actionId":"gen_1","result":{"success":true,"shapeId":"shape:abc123","imageUrl":"https://img.berryon.ai/..."}}

event: done
data: {"type":"done"}
```

### 4.3 请求体

```typescript
// POST /api/agent/chat
interface AgentChatRequest {
  projectId: string;
  message: string;
  canvasContext: {
    shapes: SimpleShape[];         // 序列化的 shape 列表
    selectedShapeIds: string[];
    viewportBounds: { x: number; y: number; w: number; h: number };
    characterCards: CharacterCardData[];
    screenshot?: string;           // base64 JPEG（Phase 2，按需）
  };
  chatHistory: ChatMessage[];      // 最近 N 条对话
  model?: string;                  // 默认 claude-sonnet-4-5
}
```

---

## 5. 详细模块设计

### 5.1 后端：Agent Route

**新文件**: `apps/api/src/routes/agent/index.ts`

```typescript
import { Hono } from "hono";
import { chatRoute } from "./chat";

export const agentRoute = new Hono().route("/chat", chatRoute);
```

**新文件**: `apps/api/src/routes/agent/chat.ts`

核心流程：
1. 验证身份 + 项目权限
2. 构建 system prompt（包含可用 actions 描述 + 画布上下文规则）
3. 构建 messages（chatHistory + 当前消息 + 画布上下文序列化）
4. 调用 `streamObject()` (Vercel AI SDK) → LLM 流式返回 JSON
5. 解析已完成的 actions，分流执行：
   - 客户端 action → SSE 发送 `event: action`
   - 服务端 action（generate_image）→ 执行 → SSE 发送 `event: action_result`
6. SSE 发送 `event: done`

**关键依赖**：
- `streamObject` from `ai` — 已有依赖
- `streamSSE` from `hono/streaming` — Hono 内置
- `@ai-sdk/anthropic` — **新增**（Claude 模型）
- `@ai-sdk/google-vertex` — 已有依赖

### 5.2 后端：System Prompt 构建

**新文件**: `apps/api/src/routes/agent/prompt.ts`

System prompt 由以下部分组成：

```
1. 角色定义
   "你是 Berryon AI 助手，一个专业的 AIGC 影像创作助手。
    你可以看到用户的无限画布，并对其进行操作。"

2. 可用操作描述 + JSON Schema
   "你可以执行以下操作：
    - message: 回复文本
    - generate_image: 生成 AI 图片
    - create_character_card: 创建角色卡
    ..."

3. 画布上下文使用规则
   "用户消息中包含画布上下文（shapes, characterCards, selectedShapeIds）。
    据此理解用户意图。坐标系原点在左上角。"

4. 响应格式
   "你必须以 JSON 格式响应：{ actions: [...] }
    一次响应可包含多个 actions。先用 message 解释，再执行操作。"

5. 行为准则
   "- 生成图片时参考角色卡信息以保持一致性
    - 放置新元素时避开已有元素
    - 用中文回复用户
    - prompt 用英文编写"
```

### 5.3 后端：Action Schema

**新文件**: `apps/api/src/routes/agent/schema.ts`

使用 Zod 定义所有 action 的 schema，供 `streamObject()` 的 `schema` 参数使用。

核心 schema：`agentResponseSchema = z.object({ actions: z.array(z.discriminatedUnion("_type", [...])) })`

7 个 action types：message, generate_image, create_character_card, update_character_card, move_shape, delete_shape, select_shape。

### 5.4 后端：服务端 Action 执行器

**新文件**: `apps/api/src/routes/agent/actions.ts`

处理需要服务端执行的 actions（目前只有 `generate_image`）。

```typescript
async function executeServerAction(action, context) {
  switch (action._type) {
    case "generate_image":
      // 复用 CompositeAIService
      const result = await context.aiService.generateImage({
        prompt: action.prompt,
        model: action.model || "nano-banana-2",
        aspectRatio: action.aspectRatio || "1:1",
        // ...
      });
      // 上传 R2
      const uploadResult = await context.r2Service.uploadImage(result.imageData, ...);
      // 扣除 credits
      await deductCredits(context.userId, creditCost);
      return { success: true, imageUrl: uploadResult.r2Url, ... };
  }
}
```

### 5.5 前端：AgentClient

**新文件**: `apps/web/src/lib/agent/agent-client.ts`

职责：
1. 收集画布上下文（调用各 PromptPart 的 build）
2. 发送到后端 SSE 端点
3. 解析 SSE 事件流
4. 执行客户端 actions（操作 tldraw editor）
5. 管理 AbortController（支持中断）

### 5.6 前端：Shape 序列化

**新文件**: `apps/web/src/lib/agent/serialize-shapes.ts`

将 tldraw shapes 转换为 LLM 友好的简化格式：

```typescript
interface SimpleShape {
  id: string;
  type: string;        // "image" | "video" | "character-card" | "text" | "draw" | ...
  x: number;           // 四舍五入到整数（减少 token）
  y: number;
  w: number;
  h: number;
  props?: Record<string, unknown>;  // 类型特有属性
}
```

坐标处理：
- 所有坐标四舍五入到整数
- 可选：应用 offset（减去 viewport 左上角坐标，让 LLM 处理更小的数字）

### 5.7 前端：SSE 解析器

**新文件**: `apps/web/src/lib/agent/sse-parser.ts`

解析 `text/event-stream` 响应，提取事件类型和 JSON data。

### 5.8 前端：Agent Store

**新文件**: `apps/web/src/stores/use-agent-store.ts`

```typescript
interface AgentState {
  isOpen: boolean;              // ChatPanel 是否展开
  isWorking: boolean;           // Agent 是否工作中
  chatHistory: ChatMessage[];
  pendingActions: string[];     // 等待结果的服务端 action IDs

  togglePanel: () => void;
  sendMessage: (message: string) => void;
  addMessage: (msg: ChatMessage) => void;
  interrupt: () => void;
  clearHistory: () => void;
}
```

### 5.9 前端：ChatPanel

**新文件**: `apps/web/src/components/canvas/chat-panel.tsx`

画布右侧的对话面板。

```
┌─────────────────────┐
│ Berryon AI 助手   ✕ │ ← header + 关闭按钮
├─────────────────────┤
│                     │
│ 用户: 帮我创建一个   │ ← 滚动区域
│       女主角角色卡   │
│                     │
│ AI: 好的，我来创建   │
│     一个角色卡。     │
│     [创建中...]      │
│                     │
├─────────────────────┤
│ [输入消息...]   [↩] │ ← 输入框 + 发送按钮
└─────────────────────┘
```

- 默认收起（只显示悬浮 AI 按钮），点击展开
- 展开宽度 360px
- 使用 `pointer-events-auto`（在 InFrontOfTheCanvas 中）
- 支持 Markdown 渲染
- 显示 Agent 操作实时状态

### 5.10 集成到画布

**修改**: `apps/web/src/components/canvas/tldraw-canvas.tsx`

在 `InFrontOfTheCanvas` 中添加 `<ChatPanel />`。

**修改**: `apps/api/src/index.ts`

添加 `.route("/api/agent", agentRoute)`。

---

## 6. 文件结构总览

```
apps/
├── api/src/
│   ├── routes/
│   │   └── agent/                    # 新增
│   │       ├── index.ts              # route 入口
│   │       ├── chat.ts               # POST /api/agent/chat (SSE)
│   │       ├── prompt.ts             # system prompt 构建
│   │       ├── schema.ts             # action JSON schemas (Zod)
│   │       └── actions.ts            # 服务端 action 执行器
│   └── index.ts                      # 修改：挂载 agentRoute
│
├── web/src/
│   ├── lib/agent/                    # 新增
│   │   ├── agent-client.ts           # AgentClient 类
│   │   ├── serialize-shapes.ts       # shape 序列化
│   │   └── sse-parser.ts             # SSE 解析器
│   ├── stores/
│   │   └── use-agent-store.ts        # 新增
│   └── components/canvas/
│       ├── chat-panel.tsx            # 新增
│       └── tldraw-canvas.tsx         # 修改：集成 ChatPanel
```

---

## 7. 数据流详解

### 用户发送消息的完整流程

```
1. 用户在 ChatPanel 输入 "帮我生成一张夕阳下的女孩照片"

2. AgentStore.sendMessage()
   └── AgentClient.sendMessage()

3. 构建画布上下文
   ├── serializeShapes() → SimpleShape[]
   ├── getCharacterCards() → CharacterCardData[]
   └── getSelectedShapeIds()

4. POST /api/agent/chat (SSE)
   body: { projectId, message, canvasContext, chatHistory }

5. 后端处理
   ├── buildSystemPrompt()
   ├── buildMessages()
   └── streamObject() → LLM 流式返回:
       {
         "actions": [
           { "_type": "message", "text": "好的，我来生成一张..." },
           { "_type": "generate_image", "prompt": "a girl in sunset...", "aspectRatio": "16:9" }
         ]
       }

6. 后端逐个处理已完成 action
   ├── message → SSE event: action → 前端显示消息
   └── generate_image → 服务端执行
       ├── SSE event: action (通知前端创建 placeholder)
       ├── CompositeAIService.generateImage()
       ├── R2 上传 + credit 扣除
       └── SSE event: action_result { imageUrl, shapeId }

7. 前端接收 action_result
   ├── 替换 placeholder 为真实图片
   └── requestCanvasSave()
```

---

## 8. 分期实施计划

### Phase 1：基础对话 + 画布感知（MVP）

**目标**：用户能与 AI 对话，AI 能看到画布内容并回复文本。

**范围**：
- 后端：`/api/agent/chat` SSE 端点 + prompt + schema
- 前端：ChatPanel UI + AgentClient + AgentStore + SSE 解析
- PromptParts：ViewportShapesPart, CharacterCardsPart（文本，不含截图）
- Actions：**MessageAction only**（仅文本回复）
- LLM：Claude Sonnet 4.5 (via `@ai-sdk/anthropic`)

**新增依赖**：`@ai-sdk/anthropic`

| 操作 | 文件 | 行数 |
|------|------|------|
| 新建 | `apps/api/src/routes/agent/index.ts` | ~20 |
| 新建 | `apps/api/src/routes/agent/chat.ts` | ~150 |
| 新建 | `apps/api/src/routes/agent/prompt.ts` | ~100 |
| 新建 | `apps/api/src/routes/agent/schema.ts` | ~30 |
| 新建 | `apps/web/src/lib/agent/agent-client.ts` | ~150 |
| 新建 | `apps/web/src/lib/agent/serialize-shapes.ts` | ~80 |
| 新建 | `apps/web/src/lib/agent/sse-parser.ts` | ~60 |
| 新建 | `apps/web/src/stores/use-agent-store.ts` | ~100 |
| 新建 | `apps/web/src/components/canvas/chat-panel.tsx` | ~250 |
| 修改 | `apps/api/src/index.ts` | +3 |
| 修改 | `apps/web/src/components/canvas/tldraw-canvas.tsx` | +5 |

**验证**：
1. ChatPanel 能展开/收起
2. 输入消息 → AI 文本回复流式显示
3. AI 回复包含对画布 shapes 的正确描述
4. Credits 不被消耗
5. `pnpm check` 通过

**Status**: Not Started

### Phase 2：画布操作 Actions

**目标**：AI 能创建/修改/删除画布元素。

**新增 Actions**：CreateCharacterCard, UpdateCharacterCard, MoveShape, DeleteShape, SelectShape

**新增 PromptParts**：SelectedShapesPart, CanvasScreenshotPart（按需）

**修改文件**：schema.ts, agent-client.ts, prompt.ts, chat.ts

**验证**：
1. "创建一个叫小红的角色卡" → 画布出现角色卡
2. "把这个图片移到右边" → 图片移动
3. "删除这个" → 元素删除

**Status**: Not Started

### Phase 3：AI 图片生成集成

**目标**：AI 通过对话生成图片到画布。

**新增 Actions**：GenerateImageAction（服务端执行）

**新增模块**：`actions.ts`（服务端执行器），Placeholder 集成

**验证**：
1. "帮我生成一张赛博朋克城市" → placeholder → 真实图片
2. Credits 正确扣除
3. 失败时 placeholder 清理 + AI 报告错误
4. 引用角色卡生成一致性图片

**Status**: Not Started

### Phase 4：高级能力

- GenerateVideoAction
- InpaintAction
- 多步 Agent loop
- 对话中引用画布元素
- 画布元素自动排列

**Status**: Not Started

---

## 9. 关键技术决策

### 9.1 LLM Provider

| 决策 | 选择 | 原因 |
|------|------|------|
| Agent LLM | **Claude Sonnet 4.5** | 最佳 tool use 能力，JSON mode 可靠 |
| SDK | **Vercel AI SDK** | 已有依赖，`streamObject()` 直接可用 |
| 图片生成 | **复用 CompositeAIService** | 不重复建设 |

### 9.2 画布感知策略

Phase 1 只发文本描述（shapes 列表 + 角色卡详情），Phase 2 加截图。

### 9.3 对话历史

Phase 1 仅内存（Zustand store）。刷新丢失。后续考虑持久化。

### 9.4 Credit 策略

| 操作 | Credit 消耗 |
|------|------------|
| AI 对话 | **0**（免费） |
| 图片生成 | 与现有一致（按模型+尺寸） |
| 视频生成 | 与现有一致 |

AI Agent 对话本身免费，只在执行生成操作时消耗 credit。

---

## 10. 与现有系统的集成

### 不修改现有代码的原则

Agent 系统是**叠加层**，现有生成/上传流程完全不变：

```
现有（保持不变）: FloatingActionBar → useAIStore → POST /api/ai-images/generate
新增（叠加）:     ChatPanel → AgentClient → POST /api/agent/chat (SSE)
                                             → 内部复用 CompositeAIService
                                             → 内部复用 R2 + credits
```

### 复用清单

| 现有模块 | Agent 中的用途 |
|---------|--------------|
| `CompositeAIService` | 服务端 GenerateImageAction |
| `R2Service` | 生成结果上传 |
| `creditService` | 生成计费 |
| `verifyProjectAccess()` | 权限验证 |
| `createPlaceholderShape()` | 客户端 loading 状态 |
| `updatePlaceholderWithImage()` | 替换为真实图片 |
| `requestCanvasSave()` | 操作后触发保存 |
| `CharacterCardShapeUtil` | AI 创建/读取角色卡 |

---

## 11. 风险与降级

| 风险 | 降级方案 |
|------|---------|
| LLM JSON 格式错误 | 重试 + fallback 纯文本回复 |
| SSE 中断 | AbortController + placeholder 清理 |
| LLM 幻觉（不存在的 shapeId） | 客户端校验后跳过无效 action |
| Token 成本过高 | 限制频率 + 截图按需 + context 裁剪 |
| 请求超时（图片生成慢） | 服务端 action 异步化 + 超时通知 |
