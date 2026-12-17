<div align="center">

# Berryon

### An open-source alternative to Lovart + TapNow

Design on an infinite canvas, then build a short film shot by shot with connected text, image, video and audio nodes.

**English** | [简体中文](docs/i18n/README.zh-CN.md) | [繁體中文](docs/i18n/README.zh-TW.md) | [日本語](docs/i18n/README.ja.md) | [한국어](docs/i18n/README.ko.md) | [Español](docs/i18n/README.es.md) | [Français](docs/i18n/README.fr.md) | [Deutsch](docs/i18n/README.de.md)

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL--3.0--only-blue.svg)](LICENSE)
[![Commercial License](https://img.shields.io/badge/Enterprise-Commercial_License-black.svg)](COMMERCIAL-LICENSE.md)
[![Docker Self-Host](https://img.shields.io/badge/Self--Host-Docker_Compose-2496ED.svg)](docs/self-hosting.md)

[Try Berryon Cloud](https://berryon.ai) · [Self-host with Docker](docs/self-hosting.md) · [First video](docs/node-flow/quickstart.md) · [Transparent Pricing](https://berryon.ai/compare-pricing)

</div>

## Video (Beta)

Anyone signed in can open **New → Video**. Connect a text node to an image node to plan a keyframe, then connect the image to a video node. Review shots on the storyboard, adjust voiceover and captions on the timeline, and export in your browser.

Build the graph manually in this beta. You can edit and connect nodes without a model API key. **Flow Agent is disabled.** Template publishing and management remain admin-only.

![Berryon video workspace with connected nodes and the film panel](docs/assets/oss/node-flow-beta.png)

## Run locally with Docker

Install Git, a POSIX shell (`sh`) and Docker with Compose v2.20 or later. Start Docker, then run these commands in a terminal.

```sh
git clone https://github.com/Berryon/berryon.git
cd berryon
sh scripts/setup-selfhost.sh
```

The script creates `.env.selfhost` with random secrets and starts the stack. Existing settings are preserved. Keep this file private and back it up with your data. The first build downloads images and dependencies, so allow extra time.

Open [localhost:8080](http://localhost:8080) and request an email sign-in code. In the default local setup, read the six-digit code from the API logs. Keep these logs private.

```sh
docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost logs --tail 60 api
```

After signing in, [open the examples](http://localhost:8080/examples/) and pick one of the four sample projects. Berryon creates an editable copy of the original in your local workspace. No API key is needed.

To start with a blank canvas, choose **New → Video**. Add a text node, type a line, wait for **Saved**, then reopen the project from **Video → My videos**.

### Which API keys do I need?

Local editing and export need no keys. For AI, edit `.env.selfhost` and rerun `sh scripts/setup-selfhost.sh`. Providers charge for generation.

- **Images and video** — One key covers both. Set `FAL_KEY` or `APIMART_API_KEY` and check [supported inputs and limits](docs/self-hosting.md#media-model-coverage).
- **Design Agent and text nodes** — Add `OPENAI_API_KEY` or `ANTHROPIC_API_KEY`. A fresh setup includes the official base URLs and default model IDs. For a compatible service, set its key, base URL and model together.

<details>
<summary>fal.ai (<code>FAL_KEY</code>) · 19 image models, 15 video models</summary>

- **Images** — Nano Banana 2, 2.1, 3, Pro · GPT Image 2, 2.5 Flare, 2.5 Sunburst, 2.6 Flare, 2.6 Sunburst · Seedream 4.5, 5 Lite, 5 Pro, 5.5 · FLUX.2 Pro, FLUX.3 Image, FLUX.3 Image Klein · Kling Image 4.0, Kling Image 4.0 Long Image · Ideogram 4.5
- **Video** — Veo 3.1, 3.1 Fast · Kling 3.0 Pro, 4.5 Preview · Seedance 1.5 Pro, 2.0, 2.0 Fast, 2.5, 2.5 Flash · MiniMax H3 · Grok Imagine Video 1.5 · Happy Horse · MAGI-2 · HappyWan, HappyWan Prime

</details>

<details>
<summary>APIMart (<code>APIMART_API_KEY</code>) · 22 image models, 15 video models</summary>

- **Images** — Nano Banana 2, 2.1, 3, Pro · GPT Image 2, 2.5 Flare, 2.5 Sunburst, 2.6 Flare, 2.6 Sunburst · Seedream 4.5, 5 Lite, 5 Pro, 5.5 · FLUX.2 Pro, FLUX.3 Image, FLUX.3 Image Klein · Kling Image 4.0, Kling Image 4.0 Long Image · Midjourney v7, v8.1, v8.2 · GPT Image 1.5
- **Video** — Veo 3.1, 3.1 Fast · Kling 3.0 Pro, 4.5 Preview · Seedance 1.5 Pro, 2.0, 2.0 Fast, 2.5, 2.5 Flash · MiniMax H3 · Grok Imagine Video 1.5 · Happy Horse · MAGI-2 · HappyWan, HappyWan Prime

Check that your account can use the older GPT Image 1.5 and Seedance 1.5 Pro endpoints.

</details>

[Four combinations, copyable examples and upgrade notes](docs/self-hosting.md#provider-keys)

<details>
<summary>Configure before starting</summary>

Run these commands from the repository root, editing `.env.selfhost` between steps if needed. The first command generates the secrets for you. If setting them manually, run `openssl rand -hex 32` separately for each secret in a terminal and paste only the output into the file. Keep `POSTGRES_PASSWORD` and the password in `DATABASE_URL` identical.

```sh
sh scripts/setup-selfhost.sh --init-only
```

```sh
sh scripts/setup-selfhost.sh
```

</details>

## Design

Arrange references, brand assets and layouts on an infinite canvas. With a model configured, ask the Design Agent to generate variations using a Brand Kit, a Moodboard or a canvas reference.

![Berryon design canvas](docs/assets/oss/infinite-design-canvas.png)

## Model access, costs and data

**Self-hosted (BYOK).** Add your own keys in **Settings → API Keys (BYOK)**. You pay the provider directly. Berryon adds no platform fee. You cover your own infrastructure.

**Berryon Cloud.** Usage is charged to your prepaid balance at the supplier price plus a **20%** platform fee. Review the estimate before running a batch. Stopping a queue can still leave charges for tasks already submitted.

**Data flow.** The default Docker stack stores projects in PostgreSQL and media in RustFS. When you use an external model, the provider receives the prompts and reference media needed for that request.

**Export.** Try desktop Chrome or Edge for MP4. If your browser lacks the required H.264 or AAC support, export may fall back to WebM.

![Self-hosted provider settings](docs/assets/oss/selfhost-byok-settings.png)

## Architecture

The Docker stack runs five services. Caddy serves the web app and proxies API and media requests. The API and worker share PostgreSQL and S3-compatible storage.

| Package / App | Responsibility |
| :--- | :--- |
| `apps/web` | React 19 + React Router v8 Framework Mode UI, tldraw Infinite Canvas, Node Flow & Storyboard UI, BYOK Settings |
| `apps/api` | Hono REST/SSE API, Drizzle ORM, Better Auth, AES-256-GCM (BYOK) |
| `apps/worker` | Self-host generation job queue consumer & media materializer writing directly to RustFS / S3 |
| `packages/shared` | Shared Zod schemas, balance & pricing math, model capability catalogs |
| `packages/generation-core` | Provider-agnostic request/settlement contracts for APIMart and fal.ai |

## Local Monorepo Development

Node.js 24 · pnpm 12.5.1

For local development, configure [API](apps/api/.env.example) and [Web](apps/web/.env.example) environment files first. Run the three development processes in separate terminals.

```bash
corepack enable
corepack pnpm@12.5.1 install
pnpm docker:up          # Start local PostgreSQL
pnpm db:migrate
pnpm dev:api            # Start Hono API
pnpm dev:web            # Start React Router web app
pnpm dev:worker         # Start self-host generation worker
```

## Licensing & Enterprise Use

Berryon offers an [AGPL-3.0-only](LICENSE) license and a [commercial license](COMMERCIAL-LICENSE.md) from [DUMBOTECH LTD](https://berryon.ai/enterprise). For commercial licensing, contact `enterprise@berryon.ai`. External contributors must accept the [CLA](CLA.md).

<sub>Berryon is an independent project with no affiliation to Lovart or TapNow.</sub>
