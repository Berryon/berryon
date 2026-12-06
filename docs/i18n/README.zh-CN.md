<div align="center">

# Berryon

### 开源、可自托管的 Lovart + Libtv 统一替代方案*

**双画布 AI 创作工作台：无限设计 Agent 画布 + 可视化 Node Flow 与分镜管线 —— 支持 BYOK 自带密钥与完整数据主权**

[English](../../README.md) | **简体中文** | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | [한국어](README.ko.md) | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md)

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL--3.0--only-blue.svg)](../../LICENSE)
[![Commercial License](https://img.shields.io/badge/Enterprise-Commercial_License-black.svg)](../../COMMERCIAL-LICENSE.md)
[![Docker Self-Host](https://img.shields.io/badge/Self--Host-Docker_Compose-2496ED.svg)](#3-分钟-docker-compose-自托管快速启动)

[官网](https://berryon.ai) · [透明定价对比](https://berryon.ai/compare-pricing) · [企业版授权](https://berryon.ai/enterprise) · [快速启动](#3-分钟-docker-compose-自托管快速启动)

</div>

---

## 为什么选择 Berryon？

当下的 AI 视觉与视频团队往往被迫在两个割裂的闭源 SaaS 工具之间来回切换：一端是面向创意设计的 **AI 无限画布**（如 Lovart），另一端是面向视频分镜与工作流编排的 **节点流/故事板工具**（如 Libtv），同时还需承担高昂的席位月费、过期积分与资产锁定风险。

**Berryon 将这两种创作范式合二为一**。通过 Docker Compose，你可以 3 分钟在自己的服务器上部署完整工作台，接入自己的 API Key（BYOK），享受 **0% 平台抽成**。

| 能力维度 | 闭源 SaaS 工具（Lovart / Libtv） | **Berryon 开源版** |
| :--- | :--- | :--- |
| **无限设计 Agent 画布** | 闭源独立产品 | **原生内置**（`/canvas/:id` — tldraw + AI 设计 Agent、Brand Kits、情绪板、Skill 技能包） |
| **Node Flow 与分镜管线** | 需另购订阅 | **原生内置**（`/flows/:id` — 可视化 DAG + Flow Agent 自动规划器、故事板、批量队列、时间轴） |
| **部署与数据主权** | 仅限官方云 | **Docker Compose 自托管**（PostgreSQL + RustFS S3 兼容对象存储） |
| **API 密钥与计费** | 席位订阅 + 积分月底清零 | **BYOK（$0 平台费）** 或云端 PAYG 按量付费（`1 积分 = $0.01 USD`，永不过期） |
| **源码与二开扩展** | 闭源不可改 | **AGPL-3.0-only 开源** + 支持商业化闭源授权 |

---

## 实机演示（本地 Docker 开源版实拍）

> 以下全部截图均直接采集自本地运行的 **5 容器开源 Docker Compose 环境**（`http://localhost:8080`）。

### 1. 无限设计 Agent 画布 *(Lovart 开源替代)*

通过自然语言与设计 Agent 协作，一键调用 **Skill 技能包**、**Brand Kit 品牌规范**、**Moodboard 情绪板** 以及 `@` 引用画布元素。Agent 会自动拆分画面构图、调用生图/生视频模型、将媒体资产存入本地 **RustFS / S3**，并直接排版上画布。

![本地 Docker 开源版中的无限设计 Agent 画布](../assets/oss/infinite-design-canvas.png)

### 2. 可视化 Node Flow 与 Flow Agent *(Libtv 开源替代)*

用自然语言描述多镜头商业短片需求，**Flow Agent** 即可自动生成并连接可执行工作流图（`文案创意 Brief -> 关键帧生图节点 -> 视频镜头节点 -> 配音音频节点`），同时集成 **Storyboard 故事板**、**一致性工具**、**批量任务队列** 与 **Timeline 时间轴**。

![本地 Docker 开源版中的可视化 Node Flow 与 Flow Agent](../assets/oss/node-flow-agent.png)

### 3. BYOK 自带密钥与本地存储状态

在设置面板的 4 个精简配置卡片中保存个人密钥——**OpenAI 兼容协议**（OpenAI、DeepSeek、OpenRouter、Ollama）、**Anthropic 兼容协议**（Claude、MiniMax）、**APIMart** 与 **fal.ai**，服务端采用 **AES-256-GCM** 加密落盘。用户级 BYOK 会优先覆盖 `.env.selfhost` 服务端默认配置，界面同步展示 **Self-Host Mode** 与 **S3 / RustFS** 状态。

![本地 Docker 开源版中的 BYOK 设置面板](../assets/oss/selfhost-byok-settings.png)

### 4. 透明成本定价

对比上游模型商原价与云端按量付费公式（`1 积分 = $0.01 USD + 5.5% + $0.40/次充值`，永不过期）；或直接通过 Docker + BYOK 自托管，享受 **$0.00 平台附加费**，在 Nano Banana 2 与 Pro 上相比公开年费订阅方案成本降低 **3.6x–8.4x**。

![本地 Docker 开源版中的透明定价对比页](../assets/oss/transparent-pricing.png)

---

## 系统架构

Berryon 基于 **pnpm workspaces** 与 **Turborepo** 构建，Docker Compose 自托管版在 `:8080` Caddy 网关后运行 **5 个容器服务**：

```text
浏览器 (:8080)
   │
   ▼
┌──────────────────────────────┐
│  web (React 19 + Caddy)      │  ── 静态 SPA/SSR + 反向代理 (/api/*, /media/*)
└───────┬─────────────┬────────┘
        │ /api/*      │ /media/*
        ▼             ▼
┌──────────────┐  ┌─────────────────────────────┐
│  api (Hono)  │  │  s3 (RustFS 1.0.7 S3, :9000)│
└──────┬───────┘  └──────────────▲──────────────┘
       │                         │
       ▼                         │
┌──────────────────┐    ┌────────┴─────────┐
│ postgres (PG 16) │◄───│  worker (Node)   │
└──────────────────┘    └──────────────────┘
   任务、积分、加密 BYOK    APIMart / fal.ai 异步轮询与媒体落盘
```

| 模块 / 应用 | 职责说明 |
| :--- | :--- |
| `apps/web` | React 19 + React Router v8 UI、tldraw 无限画布、Node Flow 与故事板界面、BYOK 设置页 |
| `apps/api` | Hono REST/SSE API、Drizzle ORM、Better Auth 认证、AES-256-GCM BYOK 存储、Agent 与 Flow 规划引擎 |
| `apps/worker` | 自托管生成任务队列消费者与媒体转存器，直接写入 RustFS / S3 |
| `packages/shared` | 共享 Zod Schema、积分与定价模型、模型能力目录 |
| `packages/generation-core` | 面向 APIMart 与 fal.ai 的统一生成请求与结算契约 |

---

## 3 分钟 Docker Compose 自托管快速启动

### 环境准备

- **Docker Engine** 与 **Docker Compose v2**（`docker compose version`）
- **极简双密钥配置（1 个媒体密钥 + 1 个 LLM 密钥即可启动）**：
  - **媒体生成（二选一）**：`APIMART_API_KEY` *（主推）* **或** `FAL_KEY`（两者同时配置时，Berryon 优先使用 APIMart）
  - **Agent 与 Flow LLM（二选一）**：**OpenAI 兼容协议**（`OPENAI_API_KEY` + `OPENAI_BASE_URL` + `OPENAI_MODEL`，支持 DeepSeek、OpenAI、OpenRouter、Ollama）**或** **Anthropic 兼容协议**（`ANTHROPIC_API_KEY` + `ANTHROPIC_BASE_URL` + `ANTHROPIC_MODEL`，支持 Claude、MiniMax）

### 1. 克隆仓库并配置环境变量

```bash
git clone https://github.com/Berryon/berryon.git
cd berryon
cp .env.selfhost.example .env.selfhost
```

编辑 `.env.selfhost`，填入安全密钥与极简媒体 + LLM API Key：

运行 `openssl rand -hex 32` 生成随机十六进制密码。将同一输出填入 `POSTGRES_PASSWORD` 和 `DATABASE_URL` 的密码位置。

```bash
# 必填安全与对象存储密钥
POSTGRES_PASSWORD=change-me-strong-password
DATABASE_URL=postgresql://berryon:change-me-strong-password@postgres:5432/berryon
BETTER_AUTH_SECRET=$(openssl rand -hex 32)
BYOK_ENCRYPTION_KEY=$(openssl rand -hex 32)
S3_ACCESS_KEY_ID=berryon-s3-admin
S3_SECRET_ACCESS_KEY=change-me-strong-s3-secret

# 第一步：媒体生成供应商密钥（二选一；同时配置时优先 APIMart）
APIMART_API_KEY=sk-...
# 或使用 fal.ai：
# FAL_KEY=...

# 第二步：Agent 与 Flow LLM 密钥（两种协议二选一）
# 方案一：OpenAI 兼容协议（以 DeepSeek 为推荐示例，亦支持 OpenAI / OpenRouter / Ollama）
OPENAI_API_KEY=sk-...
OPENAI_BASE_URL=https://api.deepseek.com
OPENAI_MODEL=deepseek-chat
# 方案二：Anthropic 兼容协议（Claude / MiniMax）
# ANTHROPIC_API_KEY=sk-ant-...
# ANTHROPIC_BASE_URL=https://api.anthropic.com
# ANTHROPIC_MODEL=claude-sonnet-4-6
```

> **提示**：当 `TURNSTILE_SITE_KEY` 与 `RESEND_API_KEY` 留空时，自托管 API 会直接在日志中打印 6 位邮箱验证码，无需外网域名或邮件服务即可立即可用。

### 2. 启动 5 容器服务栈

```bash
docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost up -d --build
```

等待约 20–40 秒完成数据库迁移和健康检查后，浏览器打开：

👉 **[http://localhost:8080](http://localhost:8080)**

1. 点击 **Sign In**，输入任意邮箱，通过 `docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost logs api --tail 30` 读取 6 位登录验证码。
2. 自托管账户默认自动获得 **10,000 永久本地积分**，并已关闭 Stripe 首充付费墙拦截。
3. 可随时前往 **头像菜单 → Settings → API Keys (BYOK)** 为每个账号配置独立的加密 API Key。

---

## 本地 Monorepo 开发调试

若需在容器外进行开发与贡献代码（需要 **Node 24** 与 **pnpm 12.5.1**）：

```bash
corepack enable
corepack pnpm@12.5.1 install
pnpm docker:up          # 启动本地 PostgreSQL
pnpm dev:api            # 启动 Hono API 服务
pnpm dev:web            # 启动 React Router 前端应用
pnpm dev:worker         # 启动本地生成任务 Worker
```

---

## 支持的 AI 供应商

| 类别 | 支持供应商 | 说明 |
| :--- | :--- | :--- |
| **设计 Agent 与 Flow AI (LLM)** | **OpenAI 兼容协议**（`OPENAI_API_KEY`：DeepSeek `https://api.deepseek.com` / `deepseek-chat`、OpenAI `gpt-4o`、OpenRouter、Ollama）**或** **Anthropic 兼容协议**（`ANTHROPIC_API_KEY`：Claude `claude-sonnet-4-6`、MiniMax `MiniMax-M3`） | 任选其一即可；自定义 Base URL 内置 SSRF 校验，拦截内网/私网地址 |
| **图像与视频生成** | **APIMart** **或** **fal.ai** *（同时配置时优先使用 APIMart）* | 支持文生图、图生图编辑、图层拆解、超分、抠图、图生视频、文生视频与音频 |
| **对象存储** | **RustFS 1.0.7** *（Docker 默认自带）*、AWS S3、Cloudflare R2 | 支持任何 S3 兼容存储桶（通过 `S3_ENDPOINT` 与 `S3_PRESIGN_ENDPOINT` 配置） |

---

## 开源协议与企业商业授权

Berryon 采用双许可模式（Dual-Licensing）：

- **开源协议（[`LICENSE`](../../LICENSE)）**：基于 **`AGPL-3.0-only`** 发布。你可以自由在自己的服务器上运行、学习、修改与自托管 Berryon；若对外提供经修改的网络服务，需依据 AGPL-3.0 开放相应源码。
- **商业授权（[`COMMERCIAL-LICENSE.md`](../../COMMERCIAL-LICENSE.md)）**：由 **DUMBOTECH LTD** 提供企业商业许可证，面向希望进行闭源二开、OEM 集成或内部私有化定制的企业客户，无需受 AGPL-3.0 传染条款约束。商务联系 **`enterprise@berryon.ai`** 或访问 [`https://berryon.ai/enterprise`](https://berryon.ai/enterprise)。
- **贡献者协议（[`CLA.md`](../../CLA.md)）**：所有外部代码贡献需签署 CLA，以保障项目在双许可体系下长期健康演进。

---

<p align="center">
  <sub>* Lovart 与 Libtv 为各自权利方的注册商标。Berryon 为独立开源项目，与上述产品不存在隶属、赞助或官方合作关系。</sub>
</p>
