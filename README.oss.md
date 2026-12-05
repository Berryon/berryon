# Berryon (Open Source)

**Open-source Dual Canvas AI creative studio** combining an **Infinite Design Canvas**, a **Node Flow Canvas**, and a **built-in AI Agent** in one full-stack TypeScript monorepo.

- **Website**: [https://berryon.ai](https://berryon.ai)
- **Pricing Transparency**: [https://berryon.ai/compare-pricing](https://berryon.ai/compare-pricing)
- **Enterprise Commercial License**: [https://berryon.ai/enterprise](https://berryon.ai/enterprise)
- **License**: GNU AGPL-3.0 only ([`LICENSE`](LICENSE)) + Commercial Exemption ([`COMMERCIAL-LICENSE.md`](COMMERCIAL-LICENSE.md) / [`CLA.md`](CLA.md))

---

## Architecture

Berryon pairs spatial art direction with structured workflow automation:

1. **Infinite Design Canvas** (`apps/web`, tldraw): Arrange generated images, video clips, masks, layer separations, character cards, and typography on a shared spatial board.
2. **Node Flow Canvas** (`apps/web`, `@xyflow/react`): Build repeatable multi-step image, video, and prompt pipelines with **`TX` Text AI** nodes and **`OR14` Flow Agent** orchestration.
3. **Built-in AI Agent** (`apps/api`, `packages/generation-core`): Context-aware assistant with native tool calling that inspects canvas selections, plans shots, and executes generation jobs.
4. **Media & Generation Runtime** (`apps/api`, `apps/worker`, `apps/generation-runtime`, `apps/media-processor`): Hono + Drizzle ORM + PostgreSQL + Better Auth + RustFS (S3-compatible) / Cloudflare R2 object storage.

```text
berryon/
├── apps/
│   ├── api/                 # Hono API, Better Auth, Drizzle/PostgreSQL, Agent runtime
│   ├── web/                 # React 19 + React Router v8 (Infinite Canvas + Node Flow + Public pages)
│   ├── worker/              # Background generation worker
│   ├── generation-runtime/  # Async task dispatch & settlement runtime
│   └── media-processor/     # Media materialization & post-processing
├── packages/
│   ├── generation-core/     # Shared generation & agent contracts
│   └── shared/              # Shared Zod schemas, model registries, and pricing helpers
├── docker/                  # Container configs
├── docker-compose.selfhost.yml
└── .env.selfhost.example
```

---

## Quick Start (Self-Host BYOK)

Self-hosting Berryon runs under your own infrastructure with **$0 Berryon platform fee**. You bring your own upstream supplier keys (**BYOK**) and store project records and generated assets in your own **PostgreSQL** and **RustFS** (S3-compatible) storage without passing media through Berryon Cloud servers, while model inference prompts go directly to your configured upstream providers.

### 1. Prerequisites

- Docker & Docker Compose v2
- Node.js 24 & `pnpm` `12.5.1` (for local source development)
- At least one upstream API key: APIMart, fal.ai, or Anthropic / DeepSeek (for the AI Agent / `TX` / `OR14`)

### 2. Configure Environment & Start Stack

```bash
# Copy the self-host environment template
cp .env.selfhost.example .env.selfhost
```

Before starting the containers, edit `.env.selfhost` and **replace all default secrets** using strong random values (for example via `openssl rand -base64 32`):

- `BETTER_AUTH_SECRET` (required; 32+ random characters)
- `BYOK_ENCRYPTION_KEY` (required in Docker Compose; 32+ random characters for AES-256-GCM BYOK encryption; falls back to `BETTER_AUTH_SECRET` only in custom non-Compose Node deployments)
- `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY` (strong S3 credentials for RustFS object storage)
- `POSTGRES_PASSWORD` and `DATABASE_URL` password
- Your BYOK provider keys (`APIMART_API_KEY`, `FAL_KEY`, `ANTHROPIC_API_KEY` / `DEEPSEEK_API_KEY`), or configure keys per user in **Settings → API Keys**

Then build and start PostgreSQL, RustFS (S3), API, Worker, and Web:

```bash
docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost up -d --build
```

Once healthy, open **`http://localhost:8080`** (configurable via `BERRYON_WEB_PORT`; Caddy serves the web app and proxies `/api/*` and `/media/*` locally).

For local TypeScript development without containers for the app servers:

```bash
corepack pnpm@12.5.1 install
corepack pnpm@12.5.1 docker:up
corepack pnpm@12.5.1 db:push
corepack pnpm@12.5.1 dev:api
corepack pnpm@12.5.1 dev:web
corepack pnpm@12.5.1 dev:worker
```

---

## Transparent Cloud Pricing vs. Self-Host BYOK

Berryon publishes upstream supplier list prices line by line at [berryon.ai/compare-pricing](https://berryon.ai/compare-pricing):

| Mode | Formula | Credits & Billing | Best For |
|------|---------|-------------------|----------|
| **Berryon Self-Host (BYOK)** | **$0 platform fee** | Direct billing with your APIMart / fal.ai / LLM account | Studios & developers owning their infra & keys |
| **Berryon Cloud** | **Upstream Supplier Public List + 5.5% (+ $0.40/top-up, min $10)** | `1 credit = $0.01 USD`, credits never expire | Creators wanting instant managed access without annual lock-in |

- **Image cost comparison**: Paying Berryon Cloud (billed in integer credits at `1 credit = $0.01 USD` + 5.5% top-up fee + $0.40/top-up, $10 minimum) results in **`3.6x–8.4x`** lower per-image billed unit cost on Nano Banana 2 (`$0.0211` vs. Lovart `$0.076`) and Nano Banana Pro (`$0.0317` vs. Lovart `$0.133` / Renoise `$0.267`) than verified competitor annual bundle rates (and up to **`5.1x–10.7x`** lower at 1K when measured against raw upstream supplier public list price in Self-Host BYOK mode).
- **Comparison notes**: On heavy monthly video quotas, high-tier annual bundles (such as Lovart Pro Annual or Renoise Advanced Annual) can reach `0.46x–0.95x` of upstream supplier public list price on Seedance 2.0, Seedance 2.5, and MAGI-2 when monthly quotas are fully used. Berryon is structured around non-expiring credits, zero annual lock-in, and `$0`-fee self-hosting.

---

## Licensing & Commercial Exemption

- **Open Source**: Licensed strictly under **GNU AGPL-3.0 only (`AGPL-3.0-only`)** (see [`LICENSE`](LICENSE)). Network-hosted modifications must be disclosed under AGPL-3.0.
- **Contributions**: Protected by [`CLA.md`](CLA.md) so contributors grant rights for both `AGPL-3.0-only` and commercial licensing.
- **Commercial / Enterprise License**: See [`COMMERCIAL-LICENSE.md`](COMMERCIAL-LICENSE.md) or visit [berryon.ai/enterprise](https://berryon.ai/enterprise) (`support@berryon.ai`) for proprietary forks, white-label studio portals, single-tenant/private VPC support, and scoped Enterprise Commercial & Managed VPC add-on modules (SSO/SAML, RBAC, audit log exports, DPA, and custom SLAs).

---

## Roadmap

- Expanded BYOK model & provider adapters (regional endpoints and custom OpenAI-compatible gateways)
- Self-host observability pack (OpenTelemetry metrics, worker queue dashboards, storage lifecycle hooks)
- Portable Node Flow template sharing & exportable studio workspace bundles
- Enterprise Commercial & Managed VPC add-on modules (SAML/OIDC directory sync, RBAC, and organization-level credit/quota policies)

---

## 中文简介 (Berryon 开源版)

Berryon 是一个面向 AI 视觉创作的**开源双画布工作室**，由 **DUMBOTECH LTD** 维护，在同一个 TypeScript Monorepo 中整合了：

- **无限设计画布（Infinite Design Canvas）**：基于 tldraw 的空间创作工作台，支持图像/视频生成、遮罩重绘、图层分离与角色卡管理。
- **节点工作流画布（Node Flow Canvas）**：基于 `@xyflow/react` 的可视化流程编排，内置 **`TX` Text AI** 文本节点与 **`OR14` Flow Agent** 智能编排能力。
- **内置 AI Agent**：支持原生 Tool Calling，可读取画布上下文并自动规划、派发多步骤生成任务。

### 快速自托管（BYOK 零平台抽成）

项目记录与生成素材均保留在您自有的 **PostgreSQL** 与 **RustFS / S3** 存储中，不经过 Berryon Cloud 服务器；模型推理提示词由您的实例直接发送至您配置的上游 BYOK 模型供应商。

```bash
cp .env.selfhost.example .env.selfhost
# 务必使用随机密钥（如 `openssl rand -base64 32`）替换 .env.selfhost 中的默认密钥：
# BETTER_AUTH_SECRET、BYOK_ENCRYPTION_KEY、S3_ACCESS_KEY_ID、S3_SECRET_ACCESS_KEY、POSTGRES_PASSWORD
# 并填写你的 APIMart / fal.ai / Anthropic / DeepSeek API Key
docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost up -d --build
```

启动后访问 **`http://localhost:8080`**（可通过 `BERRYON_WEB_PORT` 自定义端口）。

- **Self-Host BYOK**：**$0 平台费用**，直接对接你的上游供应商账号。
- **Berryon Cloud**：按 **上游供应商公开价 + 5.5% 充值费（+ $0.40/次，最低 $10）** 计费，`1 credit = $0.01 USD`，积分永久有效。图像单张实扣成本（按整数积分计费）较已核验竞品年付套餐低 **`3.6x–8.4x`**（Nano Banana 2 实扣 `$0.0211` 对比 Lovart `$0.076`；Nano Banana Pro 实扣 `$0.0317` 对比 Lovart `$0.133` / Renoise `$0.267`；若按 Self-Host BYOK 上游供应商 1K 原始公开价对比则低达 **`5.1x–10.7x`**）。详细逐项对比见 [berryon.ai/compare-pricing](https://berryon.ai/compare-pricing)。
- **开源协议与商业授权**：开源版本采用 **GNU AGPL-3.0 only (`AGPL-3.0-only`)**（见 [`LICENSE`](LICENSE)，贡献需遵循 [`CLA.md`](CLA.md)）；如需闭源二次开发、白标交付，或作为企业商业版与托管 VPC 扩展模块按需交付的 SSO/SAML、RBAC、审计日志导出与定制 SLA，请参阅 [`COMMERCIAL-LICENSE.md`](COMMERCIAL-LICENSE.md)、访问 [berryon.ai/enterprise](https://berryon.ai/enterprise) 或联系 `support@berryon.ai`。
