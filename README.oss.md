# Berryon (Open Source)

**Open-source Dual Canvas AI creative studio** combining an **Infinite Design Canvas**, a **Node Flow Canvas**, and a **built-in AI Agent** in one full-stack TypeScript monorepo.

- **Website**: [https://berryon.ai](https://berryon.ai)
- **Pricing Transparency**: [https://berryon.ai/compare-pricing](https://berryon.ai/compare-pricing)
- **Enterprise Commercial License**: [https://berryon.ai/enterprise](https://berryon.ai/enterprise)
- **License**: GNU AGPL-3.0 + Commercial Exemption ([`LICENSE`](LICENSE) / [`CLA.md`](CLA.md))

---

## Architecture

Berryon pairs spatial art direction with structured workflow automation:

1. **Infinite Design Canvas** (`apps/web`, tldraw): Arrange generated images, video clips, masks, layer separations, character cards, and typography on a shared spatial board.
2. **Node Flow Canvas** (`apps/web`, `@xyflow/react`): Build repeatable multi-step image, video, and prompt pipelines with **`TX` Text AI** nodes and **`OR14` Flow Agent** orchestration.
3. **Built-in AI Agent** (`apps/api`, `packages/generation-core`): Context-aware assistant with native tool calling that inspects canvas selections, plans shots, and executes generation jobs.
4. **Media & Generation Runtime** (`apps/api`, `apps/worker`, `apps/generation-runtime`, `apps/media-processor`): Hono + Drizzle ORM + PostgreSQL + Better Auth + S3/MinIO/R2 object storage.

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

Self-hosting Berryon runs completely under your own infrastructure with **$0 Berryon platform fee**. You bring your own upstream supplier keys (**BYOK**) and store assets in local **MinIO** (S3-compatible) + **PostgreSQL**.

### 1. Prerequisites

- Docker & Docker Compose v2
- Node.js 24 & `pnpm` `12.5.1` (for local source development)
- At least one upstream API key: APIMart, fal.ai, or Anthropic (for the AI Agent / `TX` / `OR14`)

### 2. Configure Environment & Start Stack

```bash
# Copy the self-host environment template
cp .env.selfhost.example .env

# Configure your PostgreSQL, MinIO S3, Better Auth secret, and BYOK provider keys
# (APIMART_API_KEY, FAL_KEY, ANTHROPIC_API_KEY / DEEPSEEK_API_KEY)

# Start PostgreSQL, MinIO, API, Worker, and Web
docker compose -f docker-compose.selfhost.yml up -d
```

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

- **Image cost transparency**: Paying supplier list `+ 5.5%` yields `3x–9x` lower per-image unit cost on models like Nano Banana 2, Nano Banana Pro, Seedream, and GPT Image compared to typical studio subscription bundles.
- **Honest trade-off**: On heavy monthly video quotas, high-tier annual bundles (such as Lovart Pro Annual or Renoise Advanced Annual) can reach `0.46x–0.95x` of supplier list on Seedance 2.0, Seedance 2.5, and MAGI-2. Berryon prioritizes non-expiring credits, zero annual lock-in, and `$0`-fee self-hosting.

---

## Licensing & Commercial Exemption

- **Open Source**: Licensed under **GNU AGPL-3.0** (see [`LICENSE`](LICENSE)). Network-hosted modifications must be disclosed under AGPL-3.0.
- **Contributions**: Protected by [`CLA.md`](CLA.md) so contributors grant rights for both AGPL-3.0 and commercial licensing.
- **Commercial / Enterprise License**: Need proprietary forks, white-label studio portals, single-tenant VPC support, SSO/SAML, RBAC, audit logs, or custom SLAs? Visit [berryon.ai/enterprise](https://berryon.ai/enterprise) or email `support@berryon.ai`.

---

## Roadmap

- Expanded BYOK model & provider adapters (regional endpoints and custom OpenAI-compatible gateways)
- Self-host observability pack (OpenTelemetry metrics, worker queue dashboards, storage lifecycle hooks)
- Portable Node Flow template sharing & exportable studio workspace bundles
- Enterprise SAML/OIDC directory sync and organization-level credit/quota policies

---

## 中文简介 (Berryon 开源版)

Berryon 是一个面向 AI 视觉创作的**开源双画布工作室**，由 **DUMBOTECH LTD** 维护，在同一个 TypeScript Monorepo 中整合了：

- **无限设计画布（Infinite Design Canvas）**：基于 tldraw 的空间创作工作台，支持图像/视频生成、遮罩重绘、图层分离与角色卡管理。
- **节点工作流画布（Node Flow Canvas）**：基于 `@xyflow/react` 的可视化流程编排，内置 **`TX` Text AI** 文本节点与 **`OR14` Flow Agent** 智能编排能力。
- **内置 AI Agent**：支持原生 Tool Calling，可读取画布上下文并自动规划、派发多步骤生成任务。

### 快速自托管（BYOK 零平台抽成）

```bash
cp .env.selfhost.example .env
# 在 .env 中填写 PostgreSQL、MinIO 存储及你的 APIMart / fal.ai / Anthropic API Key
docker compose -f docker-compose.selfhost.yml up -d
```

- **Self-Host BYOK**：**$0 平台费用**，直接对接你的上游供应商账号。
- **Berryon Cloud**：按 **上游供应商公开价 + 5.5% 充值费（+ $0.40/次，最低 $10）** 计费，`1 credit = $0.01 USD`，积分永久有效。详细模型逐项对比见 [berryon.ai/compare-pricing](https://berryon.ai/compare-pricing)。
- **开源协议与商业授权**：开源版本采用 **GNU AGPL-3.0**（贡献需遵循 [`CLA.md`](CLA.md)）；如需闭源二次开发、白标交付、私有 VPC 部署、SSO/SAML、RBAC 或定制 SLA，请访问 [berryon.ai/enterprise](https://berryon.ai/enterprise) 或联系 `support@berryon.ai`。
