<div align="center">

<img src="apps/web/public/web-app-manifest-192x192.png" width="72" height="72" alt="" />

# Berryon

**AI design and video production in one workspace**

Berryon is an open-source alternative to Lovart + TapNow. Design a poster on an infinite canvas or connect AI models to build a short film shot by shot.

[Try Berryon Cloud](https://berryon.ai) · [Run locally with Docker](#run-locally-with-docker)

**English** | [简体中文](docs/i18n/README.zh-CN.md) | [繁體中文](docs/i18n/README.zh-TW.md) | [日本語](docs/i18n/README.ja.md) | [한국어](docs/i18n/README.ko.md) | [Español](docs/i18n/README.es.md) | [Français](docs/i18n/README.fr.md) | [Deutsch](docs/i18n/README.de.md)

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL--3.0--only-blue.svg)](LICENSE)
[![Commercial License](https://img.shields.io/badge/Enterprise-Commercial_License-black.svg)](COMMERCIAL-LICENSE.md)
[![Docker Self-Host](https://img.shields.io/badge/Self--Host-Docker_Compose-2496ED.svg)](docs/self-hosting.md)

</div>

## What you can make

### Design canvas

Create a product poster by arranging photos, type and brand assets on an infinite canvas. Give the Design Agent a reference image or a moodboard, then compare variations side by side.

![Product designs and references on the design canvas](docs/assets/oss/infinite-design-canvas.png)

### Video canvas (Beta)

Connect a text prompt to an image node to create a keyframe, then use that frame to generate a shot. Arrange shots on the storyboard, add captions and voiceover on the timeline, and export the film in your browser. [Make your first video](docs/node-flow/quickstart.md)

![Connected nodes and the film timeline on the video canvas](docs/assets/oss/node-flow-beta.png)

## Get started

### Use Berryon Cloud

[Sign in to Berryon Cloud](https://berryon.ai) to start without installing anything or bringing API keys. Generations use your prepaid balance at the provider’s price plus a 20% platform fee. [View pricing](https://berryon.ai/compare-pricing)

### Run locally with Docker

You can edit both canvases and export your work without a GPU or an API key.

#### 1. Start Berryon

Install Git, a POSIX shell (`sh`) and Docker with Compose v2.20 or later. Start Docker and run the following commands.

```sh
git clone https://github.com/Berryon/berryon.git
cd berryon
sh scripts/setup-selfhost.sh
```

The script generates local secrets in `.env.selfhost` and starts the app. Keep this file private.

#### 2. Sign in and open an example

Open [localhost:8080](http://localhost:8080) and request a sign-in code with your email address. Find the six-digit code in the local API logs. Keep the logs private.

```sh
docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost logs --tail 60 api
```

After signing in, [choose one of four sample projects](http://localhost:8080/examples/) to create an editable copy. Try changing the headline on the **Marea** coffee poster or editing a caption in **Orbit** and exporting the short film.

#### 3. Enable AI generation (optional)

Add the keys you need to `.env.selfhost`, then rerun `sh scripts/setup-selfhost.sh`. One media key can generate both images and videos. Add a language model key if you also want the Design Agent or AI writing in text nodes.

| Feature | Choose one key per row |
| --- | --- |
| Image and video generation | `FAL_KEY` or `APIMART_API_KEY` |
| Design Agent and AI writing | `OPENAI_API_KEY` or `ANTHROPIC_API_KEY` |

<details>
<summary>fal.ai (<code>FAL_KEY</code>) · 19 image models, 15 video models</summary>

- **Images** — Nano Banana 2, 2.1, 3, Pro · GPT Image 2, 2.5 Flare, 2.5 Sunburst, 2.6 Flare, 2.6 Sunburst · Seedream 4.5, 5 Lite, 5 Pro, 5.5 · FLUX.2 Pro, FLUX.3 Image, FLUX.3 Image Klein · Kling Image 4.0, Kling Image 4.0 Long Image · Ideogram 4.5
- **Video** — Veo 3.1, 3.1 Fast · Kling 3.0 Pro, 4.5 Preview · Seedance 1.5 Pro, 2.0, 2.0 Fast, 2.5, 2.5 Flash · MiniMax H3 · Grok Imagine Video 1.5 · Happy Horse · MAGI-2 · HappyWan, HappyWan Prime

</details>

<details>
<summary>APIMart (<code>APIMART_API_KEY</code>) · 22 image models, 15 video models</summary>

- **Images** — Nano Banana 2, 2.1, 3, Pro · GPT Image 2, 2.5 Flare, 2.5 Sunburst, 2.6 Flare, 2.6 Sunburst · Seedream 4.5, 5 Lite, 5 Pro, 5.5 · FLUX.2 Pro, FLUX.3 Image, FLUX.3 Image Klein · Kling Image 4.0, Kling Image 4.0 Long Image · Midjourney v7, v8.1, v8.2 · GPT Image 1.5
- **Video** — Veo 3.1, 3.1 Fast · Kling 3.0 Pro, 4.5 Preview · Seedance 1.5 Pro, 2.0, 2.0 Fast, 2.5, 2.5 Flash · MiniMax H3 · Grok Imagine Video 1.5 · Happy Horse · MAGI-2 · HappyWan, HappyWan Prime

</details>

Docker stores projects in PostgreSQL and media in RustFS. When you generate, the provider receives the prompts and references needed for that request. You pay the provider directly, with no Berryon platform fee.

[Self-hosting guide](docs/self-hosting.md) · [Key configuration examples](docs/self-hosting.md#provider-keys) · [Supported model inputs](docs/self-hosting.md#media-model-coverage)

## Development

### Repository layout

| Directory | Purpose |
| --- | --- |
| `apps/web` | React app with the design and video canvases |
| `apps/api` | Hono API for authentication, projects and generation requests |
| `apps/worker` | Processes generation jobs and stores the resulting media |
| `packages/shared` | Shared schemas, model capabilities and pricing |
| `packages/generation-core` | Provider requests and settlement logic |

### Run the development environment

Use Node.js 24 and pnpm 12.5.1. Configure the environment files using the [API](apps/api/.env.example) and [Web](apps/web/.env.example) examples, then run these commands from the repository root.

```sh
corepack enable
corepack pnpm@12.5.1 install
docker compose -f docker-compose.yml up -d --wait db
pnpm db:migrate
```

Start `pnpm dev:api`, `pnpm dev:web` and `pnpm dev:worker` in separate terminals.

## License

Berryon offers an [AGPL-3.0-only](LICENSE) license and a [commercial license](COMMERCIAL-LICENSE.md) from [DUMBOTECH LTD](https://berryon.ai/enterprise). For commercial licensing, contact `enterprise@berryon.ai`. External contributors must accept the [CLA](CLA.md).

<sub>Berryon is an independent project with no affiliation to Lovart or TapNow.</sub>
