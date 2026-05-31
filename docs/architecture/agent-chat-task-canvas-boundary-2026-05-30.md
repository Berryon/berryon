# Agent Chat / Task / Canvas 边界说明

日期：2026-05-30

这份文档记录右侧 Agent 当前最重要的运行边界。目标是避免把“聊天消息、任务状态、画布动作、事件日志、Product Skill”混成一团，后续改 UI/UX 或接入更多能力时可以沿着同一套关系继续做。

## 一句话结论

右侧 Agent 不是单纯的聊天框，也不是单纯的生成任务列表。它由五条线组成：

- **Chat Message**：用户和助手真正说出来的话，负责对话体验。
- **Agent Event**：runtime 发生过的结构化事件，负责状态、确认、调试和恢复。
- **Canvas Action**：模型请求改画布时产生的结构化动作，最终由前端 tldraw executor 执行。
- **Generation Task**：图片、视频、HTML 等长耗时任务，负责排队、进度、结果和成本。
- **Product Skill**：产品级能力入口，例如 Logo 设计、Instagram Post，只提供入口、默认策略和能力约束，不负责 runtime 底座。

## 总体数据流

```mermaid
sequenceDiagram
  participant User as 用户
  participant Chat as 右侧 Chat UI
  participant API as Agent Runtime API
  participant Claude as Claude API
  participant Events as Agent Event Store
  participant Task as Generation Task
  participant Canvas as tldraw Canvas

  User->>Chat: 输入需求或选择 Product Skill
  Chat->>API: POST /api/agent/chat
  API->>Events: 创建 run / 记录 text_segment
  API->>Claude: 发送预算化后的上下文和 tools
  Claude-->>API: 文本或 tool_use
  API->>Events: 记录 tool_call / tool_status / confirmation_request

  alt 非破坏性画布动作
    API-->>Chat: SSE action
    Chat->>Canvas: 执行 move/select/arrange
    Chat->>Canvas: requestCanvasSave
  else 破坏性动作需要确认
    API-->>Chat: confirmation_request
    User->>Chat: 确认或取消
    Chat->>API: POST /api/agent/confirmations/confirm 或 cancel
    API-->>Chat: 返回 streamEvents
    Chat->>Canvas: 复用 SSE action executor
  else 长耗时生成任务
    API->>Task: 提交生成任务
    Task->>Events: 记录 queued/running/succeeded/failed
    Events-->>Chat: 结果卡和状态卡
  end
```

## 哪些东西应该展示给用户

Agent Event Store 可以记录很多内部事件，但右侧消息列表不应该原样把所有事件都变成卡片。展示边界如下：

| 类型 | 是否进入用户消息流 | 原因 |
| --- | --- | --- |
| `chatHistory` | 是 | 这是用户和助手真正说出来的话。 |
| `text_segment` | 无聊天历史时可兜底展示；有聊天历史时隐藏 | 防止同一段文字同时以消息气泡和事件卡重复出现。 |
| `tool_call` | 否 | 这是 runtime 内部技术事件，用户通常不需要看 JSON 级调用。 |
| `tool_status` | 是 | 可以表达“正在整理画布”“生成失败”等可理解状态。 |
| `confirmation_request` | 是 | 用户需要明确批准或取消。 |
| `canvas_change` | 可展示为结果/状态 | 让用户知道画布发生了什么。 |

## 画布动作的责任边界

Claude 只负责提出结构化 intent，例如：

```json
{
  "_type": "arrange_shapes",
  "layout": "row",
  "positions": [
    { "shapeId": "image-a", "x": 0, "y": 0 },
    { "shapeId": "shape:image-b", "x": 340, "y": 0 }
  ]
}
```

真正改变画布的是前端 executor：

- 后端把 tool 结果通过 SSE `action` 发给前端。
- 前端在 `apps/web/src/lib/agent/action-executor` 里执行 tldraw update。
- 执行成功后必须触发画布保存。
- shape id 需要兼容模型输出的裸 id 和 tldraw 的 `shape:` 前缀 id。

当前规则：

- `arrange_shapes` 是非破坏性动作，默认直接执行，不再卡在确认态。
- `delete_shape` 等破坏性动作继续需要确认。
- 右侧确认卡点击确认后，前端调用 confirmation API，并把返回的 `streamEvents` 重新喂给同一条 SSE action executor，避免第二套执行逻辑。

## 取消与运行态

运行态不是一个“无限等待”的状态。前端需要保留当前请求的 `AbortController`，用户点击停止按钮时：

- abort 当前请求；
- 清掉 abort controller；
- 把 `isWorking` 置回 `false`；
- UI 从“方块停止按钮”回到发送按钮。

这解决的是“本轮聊天/工具流取消”。长耗时 generation task 的取消应走 task 自己的 cancel API，不能混在聊天请求 abort 里。

## Product Skill 的位置

Product Skill 是产品入口，不是 runtime 底座。

正确位置：

- 空态展示 Logo 设计、Instagram Post、跨平台适配等入口。
- 用户选择后，下一次 chat request 带上 `selectedSkillId`。
- 请求发送后清空 `selectedSkillId`。

不正确位置：

- 不应该长期常驻在 composer 底部。
- 不应该把状态、权限、成本、恢复都塞进 Skill 概念里。

后续可以支持 `@` 或 `/` 在中途唤起能力，但这属于调用入口升级，不改变 runtime 边界。

## Event Store 和 Context Window 的关系

Event Store 是后端长期记录，Context Window 是每次发给模型的有限上下文。

```mermaid
flowchart LR
  A["agent_events: 完整历史"] --> B["Context Builder"]
  C["chat messages: 用户可见对话"] --> B
  D["canvas summary: 当前画布摘要"] --> B
  E["generation task summary: 任务摘要"] --> B
  B --> F["Claude context window: 本轮可见资料"]
```

关键点：

- Event Store 不等于模型上下文。
- Event Store 可以长期存，Context Window 必须预算化、裁剪、摘要。
- UI 恢复、审计、debug 依赖 Event Store。
- 模型下一轮判断依赖 Context Builder 选出来的内容。

## 前端获取信息方式

当前推荐拆分：

- 本轮实时响应：SSE。
- 历史事件和刷新恢复：query 拉取 agent events。
- 生成任务进度：generation task 状态源，UI 可以轮询或订阅。
- 画布最终状态：tldraw editor state + canvas save。

这意味着“生成中的 placeholder 同时出现在画布和右侧消息列表”不是一份 DOM 被复制两份，而是同一个 generation task / agent event 被两个 UI surface 各自渲染。

## 冒烟测试清单

1. 空白聊天态能看到 Product Skill chips。
2. 发送普通聊天后，Product Skill chips 不再常驻 composer。
3. 运行中显示停止按钮，点击后回到可发送状态。
4. 让 Agent 整理画布图片时，`arrange_shapes` 不应留下等待确认卡。
5. 如果出现删除类破坏性动作，右侧应出现确认/取消卡。
6. 刷新项目后，历史消息不应在底部重复出现两张“你/助手”事件卡。

