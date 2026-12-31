<h1 align="center"><img src="apps/web/public/web-app-manifest-192x192.png" width="42" height="42" alt="" /> Berryon</h1>

<div align="center">

**An open-source alternative to Lovart + TapNow**

Design a brand campaign on an infinite canvas. Build short films and series shot by shot on a video canvas.

**[Try Berryon Cloud](https://berryon.ai/)**　·　**[Run locally with Docker](#run-locally-with-docker)**　·　**[Watch the demo (1:41)](https://berryon.ai/home-v2/demo/berryon-demo-en.mp4)**

<a href="https://berryon.ai/home-v2/demo/berryon-demo-en.mp4"><img src="docs/assets/oss/product-demo.webp" width="100%" alt="Berryon product demo: a dog photo becomes a launch campaign on the design canvas and a short film on the video canvas" /></a>

<sub>Recorded in the app, with the waiting time cut. Studio and both canvases are in this repository. The template gallery is part of Berryon Cloud.</sub>

**English** | [简体中文](docs/i18n/README.zh-CN.md) | [繁體中文](docs/i18n/README.zh-TW.md) | [日本語](docs/i18n/README.ja.md) | [한국어](docs/i18n/README.ko.md) | [Español](docs/i18n/README.es.md) | [Français](docs/i18n/README.fr.md) | [Deutsch](docs/i18n/README.de.md)

</div>

## What you can make

### Design canvas · From a product photo to a campaign

**MONO · Silver collection**　[Explore the campaign ↗](https://berryon.ai/#design)

Start with a single photo of a pair of headphones. Ask the **Design Agent** for three lighting setups. Compare them side by side and refine the close-up of the ear cup. Arrange the product shot, portraits and details on one board for the client.

![MONO headphones, portraits and product details arranged on the design canvas](docs/assets/oss/design-canvas.webp)

### Video canvas (Beta) · From a storyboard to a short film

**Summer Swing**　▶ [Watch the 5-second film](https://berryon.ai/home-v2/studio/ball.mp4) · [Make your first video](docs/node-flow/quickstart.md)

Hold on the batter’s gaze for **1.25 seconds**. Cut wide for the **3.75-second** swing. Connect the brief, keyframe and video nodes, or ask the Agent to add a shot, then trim the cuts in the film editor. Add captions or voiceover and export an MP4 in your browser.

![A text brief, a keyframe and two video shots for Summer Swing connected on the video canvas](docs/assets/oss/video-canvas.webp)

## Get started

### Use Berryon Cloud (Recommended for fastest start)

Want to use Berryon right away without managing Docker, storage, or multiple API keys? **[Berryon Cloud](https://berryon.ai/)** runs the same workspace in your browser with transparent pay-as-you-go pricing:

- **$0/month floor, zero expiring credits** — start directly in your browser with no monthly subscription and prepaid balance that never expires.
- **Exact USD quote before every run** — supplier API list price + a flat 20% platform fee, instead of opaque monthly credit pools.
- **35+ image & video models under one balance** — Nano Banana 2/3, GPT Image 2.6, Seedream 5.5, FLUX.2/3, Seedance 2.5/2.6, Veo 3.1, Kling, HappyWan, and more without opening separate provider accounts.
- **Automatic refunds on failed runs** — managed storage and generation workers with zero local maintenance.

#### Per-run cost comparison (audited Dec 2026)

| Model & Default Setting | Self-Host (BYOK) | Berryon Cloud | Lovart Starter ($19/mo) | Krea Basic ($9/mo) |
| --- | --- | --- | --- | --- |
| Nano Banana 2 (2K) | $0.018 | $0.021 | $0.114 | $0.135 |
| GPT Image 2.6 (2K med) | $0.035 | $0.042 | $0.114 | — |
| Nano Banana 3 (2K) | $0.050 | $0.060 | $0.105 | $0.068 |
| Seedream 5.5 (2K) | $0.035 | $0.042 | $0.038 | $0.047 |
| Seedance 2.5 Flash (720p, 5s) | $0.710 | $0.852 | $0.950 | $1.008 |
| Veo 3.1 (720p, 8s w/ audio) | $1.600 | $1.920 | $1.976 | $4.266 |

<sub>Subscription tiers assume 100% monthly credit utilization; unused expiring credits raise effective cost further.</sub>

**[Try Berryon Cloud](https://berryon.ai/)** · **[Compare live pricing](https://berryon.ai/compare-pricing)** · **[2026 AI canvas comparison](https://berryon.ai/blog/best-ai-canvas-tools-compared)**

### Run locally with Docker

[![Docker Self-Host](https://img.shields.io/badge/Self--Host-Docker_Compose-2496ED.svg)](docs/self-hosting.md)

You can edit both canvases and export your work without a GPU or an API key.

#### 1. Start Berryon

Install Git, a POSIX shell (`sh`) and Docker with Compose v2.20 or later. Start Docker and run the following commands.

```sh
git clone https://github.com/Berryon/berryon.git
cd berryon
sh scripts/setup-selfhost.sh
```

The script generates local secrets in `.env.selfhost` and starts the app. Keep this file private.

#### 2. Open an example

Open [localhost:8080](http://localhost:8080). You are signed in automatically on this computer, with no email or code.

[Choose one of four sample projects](http://localhost:8080/examples/) to create an editable copy. Try changing the headline on the **Marea** coffee poster or editing a caption in **Orbit** and exporting the short film.

#### 3. Enable AI generation (optional)

Add the keys you need to `.env.selfhost`, then rerun `sh scripts/setup-selfhost.sh`. One media key can generate both images and videos. Add a language model key if you also want the Design Agent or AI writing in text nodes.

| Feature | Choose one key per row |
| --- | --- |
| Image and video generation | `FAL_KEY` or `APIMART_API_KEY` |
| Design Agent and AI writing | `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, or `DEEPSEEK_API_KEY` |

<details>
<summary>fal.ai (<code>FAL_KEY</code>) · 19 image models, 16 video models</summary>

- **Images** — Nano Banana 2, 2.1, 3, Pro · GPT Image 2, 2.5 Flare, 2.5 Sunburst, 2.6 Flare, 2.6 Sunburst · Seedream 4.5, 5 Lite, 5 Pro, 5.5 · FLUX.2 Pro, FLUX.3 Image, FLUX.3 Image Klein · Kling Image 4.0, Kling Image 4.0 Long Image · Ideogram 4.5
- **Video** — Veo 3.1, 3.1 Fast · Kling 3.0 Pro, 4.5 Preview · Seedance 1.5 Pro, 2.0, 2.0 Fast, 2.5, 2.5 Flash · MiniMax H3 · Grok Imagine Video 1.5 · Happy Horse · MAGI-2 · HappyWan, HappyWan Prime · Meta Muse Video 2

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

Start Docker with Compose v2.20+ (OrbStack works too). Use Node.js 24 and pnpm 12.5.1, then run these commands from the repository root.

```sh
corepack enable
corepack pnpm@12.5.1 install
pnpm dev
```

`pnpm dev` copies the [API](apps/api/.env.example) and [Web](apps/web/.env.example) example environment files if needed, starts PostgreSQL and RustFS object storage in Docker when they are not already reachable, applies database migrations, and runs the API, web app and generation worker together. The examples sign you in as a local Dev User and configure local media storage, so image uploads and media display work without manual setup. Open the web URL printed by Portless in the terminal.

## License

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL--3.0--only-blue.svg)](LICENSE)
[![Commercial License](https://img.shields.io/badge/Enterprise-Commercial_License-black.svg)](COMMERCIAL-LICENSE.md)

Berryon offers an [AGPL-3.0-only](LICENSE) license and a [commercial license](COMMERCIAL-LICENSE.md) from [DUMBOTECH LTD](https://berryon.ai/enterprise). For commercial licensing, contact `enterprise@berryon.ai`. External contributors must accept the [CLA](CLA.md).

<sub>Berryon is an independent project with no affiliation to Lovart or TapNow.</sub>
