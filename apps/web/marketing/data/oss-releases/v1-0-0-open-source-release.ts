export const meta = {
  version: "v1.0.0",
  date: "2026-12-06",
  title: "Berryon Open Source v1.0.0 — Self-Hosted Dual-Canvas AI Workspace",
  titleZh: "Berryon 开源版 v1.0.0 — 自托管双画布 AI 创作工作台",
};

export const body = `
Berryon is now open source. Everything that made the hosted product feel like a creative instrument — the infinite design canvas, the design agent, the node-based flow canvas, storyboards, brand kits, and the image, video, and audio models — is available to run on your own hardware, with your own keys.

**Two canvases, one workspace.** The **Infinite Design Agent Canvas** gives you an unbounded surface for generation, annotation, layerization, and direct manipulation. The agent lives beside it: describe a direction, and it plans, generates, arranges, and refines shapes on the canvas while keeping your references and conversation in context. The **Node Flow Canvas** is the second surface — wire prompts, models, and media into repeatable pipelines, then let the Flow Agent build and adjust the graph with you.

**From script to storyboard to shot.** The **Visual Node Flow & Storyboard Pipeline** connects scripts, storyboard grids, per-shot settings, and video generation into one continuous path, so a sequence can be drafted, reviewed, and rendered without leaving the workspace.

**Self-hosting in one compose file.** A five-container Docker Compose stack covers the whole product:

- **PostgreSQL 16** for projects, tasks, assets, and conversation state
- **RustFS** for S3-compatible object storage of uploads and generated media
- **API + worker** services for generation queues and provider calls
- **Caddy** as the reverse proxy, with automatic HTTPS and a single entry point

Bring it up, point a domain at it, and the full workspace runs on your own infrastructure. Media, prompts, and brand material stay in storage you control.

**Bring your own keys (BYOK).** Model access is yours to configure: add **OpenAI-Compatible**, **Anthropic-Compatible**, **APIMart**, or **fal.ai** credentials and route image, video, and agent requests to the providers you trust. Every key is encrypted at rest with **AES-256-GCM** using a per-install secret, so credentials are never stored in plaintext and never leave your deployment.

**Open source, deliberately.** Berryon is released under **AGPL-3.0-only**. You can read the code, run it, modify it, and contribute back. If you offer a modified version as a network service, the license asks you to share those changes with the community that made them possible.

- Infinite Design Agent Canvas with agent-driven generation and editing
- Visual Node Flow Canvas and Storyboard Pipeline for repeatable production
- Five-container Docker Compose deployment: PostgreSQL 16, RustFS S3, API, worker, Caddy
- BYOK for OpenAI-Compatible, Anthropic-Compatible, APIMart, and fal.ai
- AES-256-GCM encryption for every stored provider key
- AGPL-3.0-only license
`;

export const bodyZh = `
Berryon 现已开源。那些让在线版本真正像一件创作工具的东西 — 无限设计画布、设计 Agent、节点式流程画布、分镜、品牌套件，以及图像、视频、音频模型 — 现在都可以跑在你自己的机器上，用你自己的密钥。

**两块画布，一个工作台。** **无限设计 Agent 画布** 提供一块没有边界的创作表面：生成、标注、图层拆分、直接拖拽调整都在这里完成。Agent 就在画布旁边：你说出方向，它会规划、生成、排布并继续打磨画布上的对象，同时把你带入的参考和对话上下文保留下来。**节点流程画布** 是第二块表面 — 把提示词、模型和媒体连成可复用的流水线，也可以让 Flow Agent 和你一起搭建、调整整张图。

**从脚本到分镜到镜头。** **可视化节点流程与分镜流水线** 把脚本、分镜网格、逐镜参数和视频生成串成一条连续的路径，一个序列可以从起草、审阅一路走到渲染，不必离开工作区。

**一个 compose 文件完成自托管。** 五容器 Docker Compose 栈覆盖整个产品：

- **PostgreSQL 16** 负责项目、任务、素材与对话状态
- **RustFS** 提供 S3 兼容对象存储，存放上传文件与生成媒体
- **API 与 worker** 服务负责生成队列和供应商调用
- **Caddy** 作为反向代理，自动处理 HTTPS，并提供唯一入口

启动栈、把域名指过来，整个工作台就运行在你自己的基础设施上。媒体、提示词和品牌素材都留在你掌控的存储里。

**自带密钥（BYOK）。** 模型访问由你配置：填入 **OpenAI-Compatible**、**Anthropic-Compatible**、**APIMart** 或 **fal.ai** 的凭据，就能把图像、视频和 Agent 请求路由到你信任的供应商。每个密钥都使用基于本次部署私有密钥的 **AES-256-GCM** 加密存储，凭据不会以明文落盘，也不会离开你的部署。

**认真开源。** Berryon 以 **AGPL-3.0-only** 发布。你可以阅读代码、运行、修改，并把改进贡献回来。如果你把修改后的版本作为网络服务提供给别人使用，许可证会请你把这些改动分享给让它们成为可能的社区。

- 无限设计 Agent 画布，支持由 Agent 驱动的生成与编辑
- 可视化节点流程画布与分镜流水线，用于可复用的生产流程
- 五容器 Docker Compose 部署：PostgreSQL 16、RustFS S3、API、worker、Caddy
- BYOK 支持 OpenAI-Compatible、Anthropic-Compatible、APIMart 与 fal.ai
- 每一份存储的供应商密钥都使用 AES-256-GCM 加密
- AGPL-3.0-only 许可证
`;
