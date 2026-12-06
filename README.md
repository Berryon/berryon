<div align="center">

# Berryon

### Open-Source, Self-Hostable Alternative to Lovart + Libtv*

**Dual-Canvas AI Creative Workspace: Infinite Design Agent Canvas + Visual Node Flow & Storyboard Pipeline — with BYOK & Full Data Sovereignty**

**English** | [简体中文](docs/i18n/README.zh-CN.md) | [繁體中文](docs/i18n/README.zh-TW.md) | [日本語](docs/i18n/README.ja.md) | [한국어](docs/i18n/README.ko.md) | [Español](docs/i18n/README.es.md) | [Français](docs/i18n/README.fr.md) | [Deutsch](docs/i18n/README.de.md)

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL--3.0--only-blue.svg)](LICENSE)
[![Commercial License](https://img.shields.io/badge/Enterprise-Commercial_License-black.svg)](COMMERCIAL-LICENSE.md)
[![Docker Self-Host](https://img.shields.io/badge/Self--Host-Docker_Compose-2496ED.svg)](#quick-start-self-host-with-docker-compose-3-minutes)

[Website](https://berryon.ai) · [Transparent Pricing](https://berryon.ai/compare-pricing) · [Enterprise](https://berryon.ai/enterprise) · [Quick Start](#quick-start-self-host-with-docker-compose-3-minutes)

</div>

---

## Why Berryon?

Most AI creative teams today juggle two disconnected closed-source SaaS tools — an **AI design agent canvas** (like Lovart) for campaign visual ideation and a **node/storyboard pipeline** (like Libtv) for repeatable multi-shot video and ad production — while paying locked-in monthly seat fees and surrendering asset ownership.

**Berryon unifies both paradigms in a single open-source workspace** you can run in 3 minutes with Docker Compose on your own infrastructure, using your own API keys (BYOK) at **0% platform markup**.

| Capability | Closed SaaS Tools (Lovart / Libtv) | **Berryon Open Source** |
| :--- | :--- | :--- |
| **Infinite Design Agent Canvas** | Proprietary / split product | **Included** (`/canvas/:id` — tldraw + AI Design Agent, Brand Kits, Moodboards, Skill Packs) |
| **Node Flow & Storyboard Pipeline** | Separate subscription | **Included** (`/flows/:id` — Visual DAG + Flow Agent workflow planner, Storyboard, Batch Queue, Timeline) |
| **Deployment & Data Ownership** | Vendor cloud only | **Self-host via Docker Compose** (PostgreSQL + RustFS S3-compatible object storage) |
| **API Keys & Billing** | Mandatory seat fees + expiring credits | **BYOK ($0 platform fee)** or Cloud PAYG (`1 credit = $0.01 USD`, non-expiring) |
| **Source Code & Extensibility** | Closed source | **AGPL-3.0-only** + Commercial Licensing for private/proprietary forks |

---

## Live Tour (Docker Self-Hosted Edition)

> All screenshots below were captured directly from a local **5-container Open-Source Docker Compose deployment** (`http://localhost:8080`).

### 1. Infinite Design Agent Canvas *(Lovart Alternative)*

Chat naturally with the Design Agent using **Skill Packs**, **Brand Kits**, **Moodboards**, and `@` canvas references. The Agent plans shoots, invokes image/video models, stores outputs in your local **RustFS / S3** bucket, and places crisp layers straight onto the infinite **tldraw** workspace.

![Infinite Design Agent Canvas running in local Docker](docs/assets/oss/infinite-design-canvas.png)

### 2. Visual Node Flow & Flow Agent *(Libtv Alternative)*

Describe a multi-shot commercial brief in plain language and let **Flow Agent** assemble an executable graph (`Creative Brief -> Keyframe Image Nodes -> Video Shot Nodes -> Voiceover Audio Node`) — complete with **Storyboard**, **Consistency Tools**, **Batch Queue**, and **Timeline**.

![Visual Node Flow & Flow Agent in local Docker](docs/assets/oss/node-flow-agent.png)

### 3. BYOK (Bring Your Own Key) & Storage Visibility

Store personal keys across 4 clean provider cards — **OpenAI-Compatible** (OpenAI, DeepSeek, OpenRouter, Ollama), **Anthropic-Compatible** (Claude, MiniMax), **APIMart**, and **fal.ai** — encrypted at rest with **AES-256-GCM** inside Settings. Per-user BYOK keys seamlessly override `.env.selfhost` server defaults, while self-host indicators confirm local **S3 / RustFS** storage.

![Self-Host BYOK Settings in local Docker](docs/assets/oss/selfhost-byok-settings.png)

### 4. Open Pricing Transparency

Compare upstream supplier list prices side by side with Berryon Cloud PAYG (`1 credit = $0.01 USD + 5.5% + $0.40/top-up`, zero expiration) — or self-host via Docker BYOK with **$0.00 platform fee**.

![Transparent Pricing in local Docker](docs/assets/oss/transparent-pricing.png)

---

## Architecture

Berryon is built as a TypeScript monorepo powered by **pnpm workspaces** and **Turborepo**. The self-host Docker stack runs **5 services** behind Caddy on `:8080`:

```text
Browser (:8080)
   │
   ▼
┌──────────────────────────────┐
│  web (React 19 + Caddy)      │  ── Static SPA/SSR + reverse proxy (/api/*, /media/*)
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
   Jobs, credits, BYOK     APIMart / fal.ai polling
```

| Package / App | Responsibility |
| :--- | :--- |
| `apps/web` | React 19 + React Router v8 Framework Mode UI, tldraw Infinite Canvas, Node Flow & Storyboard UI, BYOK Settings |
| `apps/api` | Hono REST/SSE API, Drizzle ORM, Better Auth (email OTP & optional OAuth), AES-256-GCM BYOK store, Agent & Flow planners |
| `apps/worker` | Self-host generation job queue consumer & media materializer writing directly to RustFS / S3 |
| `packages/shared` | Shared Zod schemas, credit & pricing math, model capability catalogs |
| `packages/generation-core` | Provider-agnostic request/settlement contracts for APIMart and fal.ai |

---

## Quick Start: Self-Host with Docker Compose (3 Minutes)

### Prerequisites

- **Docker Engine** + **Docker Compose v2** (`docker compose version`)
- **Minimal 1-key Media + 1-key LLM setup**:
  - **Media (choose one)**: `APIMART_API_KEY` *(recommended)* **OR** `FAL_KEY` (when both are set, Berryon prioritizes APIMart)
  - **Agent & Flow LLM (choose one)**: **OpenAI-Compatible** (`OPENAI_API_KEY` + `OPENAI_BASE_URL` + `OPENAI_MODEL` — e.g. DeepSeek, OpenAI, OpenRouter, Ollama) **OR** **Anthropic-Compatible** (`ANTHROPIC_API_KEY` + `ANTHROPIC_BASE_URL` + `ANTHROPIC_MODEL` — Claude, MiniMax)

### 1. Clone & Configure Environment

```bash
git clone https://github.com/Berryon/berryon.git
cd berryon
cp .env.selfhost.example .env.selfhost
```

Open `.env.selfhost` and set required secrets and your minimal 1-key Media + LLM configuration:

Generate a random hex password with `openssl rand -hex 32`. Use the same output for `POSTGRES_PASSWORD` and in the password position of `DATABASE_URL`.

```bash
# Required Security & Storage Secrets (generate random hex strings)
POSTGRES_PASSWORD=change-me-strong-password
DATABASE_URL=postgresql://berryon:change-me-strong-password@postgres:5432/berryon
BETTER_AUTH_SECRET=$(openssl rand -hex 32)
BYOK_ENCRYPTION_KEY=$(openssl rand -hex 32)
S3_ACCESS_KEY_ID=berryon-s3-admin
S3_SECRET_ACCESS_KEY=change-me-strong-s3-secret

# Step 1: Media Generation (CHOOSE ONE — if both are set, APIMart takes priority)
APIMART_API_KEY=sk-...
# Or use fal.ai:
# FAL_KEY=...

# Step 2: Agent & Flow LLM (CHOOSE ONE protocol)
# Option 1: OpenAI-Compatible (ready DeepSeek example; also works with OpenAI/OpenRouter/Ollama)
OPENAI_API_KEY=sk-...
OPENAI_BASE_URL=https://api.deepseek.com
OPENAI_MODEL=deepseek-chat
# Option 2: Anthropic-Compatible (Claude / MiniMax)
# ANTHROPIC_API_KEY=sk-ant-...
# ANTHROPIC_BASE_URL=https://api.anthropic.com
# ANTHROPIC_MODEL=claude-sonnet-4-6
```

> **Tip:** Leaving `TURNSTILE_SITE_KEY` / `RESEND_API_KEY` blank enables local Self-Host OTP logging directly in `docker compose logs api`, so you can sign in immediately without external DNS or email services.

### 2. Boot the 5-Container Stack

```bash
docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost up -d --build
```

Wait ~20–40 seconds for database migrations and health checks to complete, then open:

👉 **[http://localhost:8080](http://localhost:8080)**

1. Click **Sign In**, enter any email address, and read your 6-digit OTP code from `docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost logs api --tail 30`.
2. New Self-Host accounts automatically receive **10,000 local permanent credits** with Stripe paywalls disabled.
3. Open **Profile Menu → Settings → API Keys (BYOK)** anytime to add or override per-user provider keys encrypted with AES-256-GCM.

---

## Local Monorepo Development

For contributing or developing outside containers (requires **Node 24** and **pnpm 12.5.1**):

```bash
corepack enable
corepack pnpm@12.5.1 install
pnpm docker:up          # Start local PostgreSQL
pnpm dev:api            # Start Hono API
pnpm dev:web            # Start React Router web app
pnpm dev:worker         # Start self-host generation worker
```

---

## Supported Providers

| Category | Providers | Notes |
| :--- | :--- | :--- |
| **Design Agent & Flow AI (LLM)** | **OpenAI-Compatible** (`OPENAI_API_KEY`: DeepSeek `https://api.deepseek.com` / `deepseek-chat`, OpenAI `gpt-4o`, OpenRouter, Ollama) **or** **Anthropic-Compatible** (`ANTHROPIC_API_KEY`: Claude `claude-sonnet-4-6`, MiniMax `MiniMax-M3`) | Choose either protocol; custom base URLs are SSRF-validated against private/internal IP ranges |
| **Image & Video Generation** | **APIMart** **or** **fal.ai** *(APIMart prioritized when both are set)* | Supports text-to-image, image editing, decompose, upscale, remove background, image/text-to-video, and audio |
| **Object Storage** | **RustFS 1.0.7** *(default in Docker)*, AWS S3, Cloudflare R2 | Any S3-compatible bucket via `S3_ENDPOINT` & `S3_PRESIGN_ENDPOINT` |

---

## Licensing & Enterprise Use

Berryon is dual-licensed:

- **Open Source License ([`LICENSE`](LICENSE))**: Licensed under **`AGPL-3.0-only`**. You are free to run, study, modify, and self-host Berryon on your own infrastructure, provided any network-accessible modifications are shared under AGPL-3.0.
- **Commercial License ([`COMMERCIAL-LICENSE.md`](COMMERCIAL-LICENSE.md))**: Operated by **DUMBOTECH LTD** for organizations building proprietary modifications, OEM embeddings, or closed-source internal platforms without AGPL-3.0 copyleft obligations. Contact **`enterprise@berryon.ai`** or visit [`https://berryon.ai/enterprise`](https://berryon.ai/enterprise).
- **Contributor License Agreement ([`CLA.md`](CLA.md))**: All external contributions require CLA acceptance so Berryon remains sustainable under dual licensing.

---

<p align="center">
  <sub>* Lovart and Libtv are trademarks of their respective owners. Berryon is an independent open-source project and is not affiliated with, sponsored by, or endorsed by them.</sub>
</p>
