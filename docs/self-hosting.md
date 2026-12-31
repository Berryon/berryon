# Run Berryon on one computer

The [quick start](../README.md#run-locally-with-docker) builds the app from source. You need Git, a POSIX shell and a running Docker engine with the Compose v2 plugin (2.20 or newer). On Windows, use a WSL 2 Linux shell with Docker Desktop integration and clone into the Linux filesystem. The containers supply Node.js, pnpm, FFmpeg and the database. No GPU or model key is needed to edit a canvas or export your own clips.

The first build downloads images, system packages, fonts and JavaScript dependencies. Allow several minutes and several GB of free disk space. For a small machine, try allocating 6–8 GB of memory to Docker or build one service at a time. These are starting suggestions, not minimum hardware requirements.

## First run

From the repository root, run the following command.

```sh
sh scripts/setup-selfhost.sh
```

The script creates a private `.env.selfhost` with four independent random secrets. It leaves an existing file untouched. It builds the web app, API and worker, starts PostgreSQL and RustFS, and waits for startup. If an image download fails, check Docker's network access and rerun the same command. Completed build layers can be reused.

1. Open [localhost:8080](http://localhost:8080) in desktop Chrome or Edge. Use the hostname and port printed by the script if you changed the port. You are signed in automatically as the local user. No email, code or password is needed. The app opens on **Create**, where one composer makes images and videos or starts a Design Agent project. Your generations and recent projects collect on the same page.
2. Open [localhost:8080/examples/](http://localhost:8080/examples/) on your installation. Choose a skincare or coffee poster, a space short or a product film. Each click creates a new editable project in your local workspace from the bundled original. You can edit and export without any provider keys.
3. Choose **Video → Templates** to open a starter on an empty installation, or **New → Video** for a blank canvas. Follow [Make a first video](node-flow/quickstart.md) to try an export without paying a model provider.

Automatic sign-in only answers same-origin requests to `localhost`, `127.0.0.1` or `[::1]`. To require email codes instead, set `SELF_HOST_LOCAL_LOGIN=false` in `.env.selfhost` and rerun the setup command. Codes then appear in the API log as lines marked `[SELF-HOST AUTH]`:

```sh
docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost logs --tail 60 api
```

## What runs locally

| Service | Purpose | Default host access |
| --- | --- | --- |
| web | Caddy serves the app and forwards API and media requests | localhost:8080 |
| api | Authentication, project saves, media access and schema migrations | localhost:3100 |
| worker | Processes submitted generation jobs | Internal |
| postgres | Accounts, encrypted credentials, projects and task state | Internal |
| s3 | RustFS object storage for uploads and generated files | localhost:9000 |

The supplied Compose file binds host ports to IPv4 loopback. Keep this configuration local. Do not share it through a tunnel or expose the automatic local sign-in or storage service to the internet. A shared deployment needs `SELF_HOST_LOCAL_LOGIN=false`, real email delivery, HTTPS, private storage access controls and an appropriate authentication configuration. Keep `DEV_MOCK_SESSION=false`.

## Configure before startup

```sh
sh scripts/setup-selfhost.sh --init-only
```

Edit `.env.selfhost`, then run the usual setup command. Change `BERRYON_WEB_PORT`, `BERRYON_API_PORT` or `BERRYON_S3_PORT` to resolve conflicts. The generated browser, login and media URLs follow the web port. If upgrading from an older file with literal URLs, update `BETTER_AUTH_URL`, `FRONTEND_URL`, `S3_PRESIGN_ENDPOINT` and `S3_PUBLIC_URL` together. Keep the final `/media` on the public URL. Mixing localhost and 127.0.0.1 can break login or signed uploads.

## Optional upload relay

For a faster browser upload path, use a separate private S3-compatible bucket. Set `UPLOAD_RELAY_ENDPOINT` (browser-facing), `UPLOAD_RELAY_REGION`, `UPLOAD_RELAY_BUCKET`, `UPLOAD_RELAY_ACCESS_KEY_ID` and `UPLOAD_RELAY_SECRET_ACCESS_KEY` in `apps/api/.env`. Optionally set `UPLOAD_RELAY_READ_ENDPOINT` for server access. It defaults to the browser endpoint. From `apps/api`, run `pnpm exec tsx scripts/apply-upload-relay-bucket.ts --dry-run https://app.example.com` with your Web origins, then remove `--dry-run` to allow PUT and expire `uploads/` after one day. The script needs permission to read and update bucket CORS and lifecycle rules.

`UPLOAD_RELAY_AUDIENCE` defaults to `all`. Set `zh` for a Chinese language preference or Cloudflare country CN, or `off` to stop new relay URLs while pending uploads finish. Files above `UPLOAD_RELAY_MAX_BYTES` (default 104857600) go directly to primary storage. Originals always end up in primary storage. Incomplete configuration, desktop mode and local filesystem storage disable the relay.

## Provider keys

The setup script generates the four internal secrets for login, key encryption, PostgreSQL and storage. You only supply keys for the AI features you want. Local editing and export work with all provider keys empty.

1. Run `sh scripts/setup-selfhost.sh --init-only` to create the private file if needed.
2. Edit the existing lines in **`.env.selfhost`** in the repository root. Leave unused keys blank. Keep the generated secrets and port settings intact.
3. Run `sh scripts/setup-selfhost.sh` after each change so the API and worker pick it up. Restarting an existing container alone keeps its old environment.

**Upgrading an older installation?** Check the destination before pasting a key. Older templates pointed `OPENAI_BASE_URL` at DeepSeek. Setup preserves your file. For OpenAI, replace both the URL and model with the OpenAI defaults below. If you sent a key to an unintended endpoint, revoke it and issue a new one.

### Choose one media key

Set either `APIMART_API_KEY` or `FAL_KEY` for **both** text-to-image and text-to-video. You can type your own prompt directly into an image or video node. No language model is needed for that. APIMart defaults to `https://api.apimart.ai`. Keep the full fal.ai key, including any colon in it.

### Media model coverage

Try **Nano Banana 2** for an image and **Kling 3.0 Pro** for a video with either key. The picker lists the complete catalog, including models that require a different key. Your provider bills generation requests directly. Check its dashboard for access, current prices, task logs and charges. The self-hosted canvas shows the work you are submitting without predicting a dollar amount. The following tables describe requests this Docker release can build. An adapter cannot guarantee that a provider still accepts a model or that your account can run it.

| Image generation | Models |
| --- | --- |
| Either key | Nano Banana 2, 2.1, 3 and Pro · GPT Image 2, 2.5 Flare and Sunburst, 2.6 Flare and Sunburst · Seedream 4.5, 5 Lite, 5 Pro and 5.5 · FLUX.2 Pro, FLUX.3 Image and Klein · Kling Image 4.0 and Long Image |
| APIMart only | Midjourney v7, v8.1 and v8.2 · GPT Image 1.5 (legacy route, verify availability first) |
| fal.ai only | Ideogram 4.5 |

Use a prompt alone or attach reference images. For Kling Long Image, choose **Webpage** for a text-only request or **Ecommerce** with one to three product images. Nano Banana 3 supports editable SVG with either key. Separate tools have their own requirements, including APIMart for Nano Banana 3 inpainting and upscaling, and fal.ai for SeedVR upscaling.

- **APIMart** requires a reference image for a Seedream 4.5 batch. For text alone, request one image. Seedream 4.5 and 5 Lite accept up to 15 input and output images combined. FLUX.2 Pro accepts up to eight reference images and also limits their total pixel count.
- **fal.ai** accepts up to ten reference images on Seedream 4.5 and 5 Lite. Nano Banana prompts need at least three characters. For FLUX.3 Image Klein with an external reference, select a specific aspect ratio if output dimensions matter.

#### Video inputs

**APIMart default (fal.ai fallback)** · [Meta Muse Video 2](https://docs.apimart.ai/en/api-reference/videos/muse-video-ext/generation) (`muse-video-2-ext` on APIMart) generates 4–30 seconds at 720p. Use a prompt, a single first frame, or reference mode with up to 20 images, five audio clips and five videos. Each input video must last at least four seconds, with at most 30 seconds across all clips. Video-to-video bills both input and output seconds. A five-second input and a five-second output count as ten seconds.

**Available with either key**

Every row accepts text. **First frame** starts the shot from an image. **Reference images** guide its content. In the video canvas, connect images in the desired order for a first and last frame pair. Connect a clip to a model with video references to guide a new generation. Use Happy Horse video editing to modify the source clip itself.

| Model | First frame | First + last | Reference images | Video with optional images |
| --- | :---: | :---: | :---: | --- |
| Veo 3.1, Veo 3.1 Fast, Kling 3.0 Pro, Seedance 1.5 Pro | Yes | — | — | — |
| Kling 4.5 Preview | Yes | Yes | — | — |
| Seedance 2.0, 2.0 Fast, MiniMax H3 | Yes | Yes | Yes | — |
| PixVerse V7 | Yes | — | Up to 30 | — |
| Seedance 2.6 | Yes | Yes | Up to 30 | — |
| Seedance 2.6 Flash (720p and above on fal.ai) | Yes | Yes | Up to 10 | — |
| Seedance 2.5, 2.5 Flash | — | — | — | — |
| Grok Imagine Video 1.5 | See below | — | Yes | — |
| Happy Horse | Yes | — | Yes | Edit |
| MAGI-2, HappyWan, HappyWan Prime | Yes | Yes | Yes | Reference, including optional audio |

- On APIMart, Grok receives the input as an image reference. Exact first-frame alignment is not guaranteed. Check access to the older GPT Image 1.5 and Seedance 1.5 Pro routes before relying on them.
- On fal.ai, MiniMax H3 starts at five seconds. Grok reference mode supports up to seven images and 720p. Choose an explicit ratio for Grok text or reference mode and MAGI-2 image mode. Use MP3 or WAV for audio references and MP4 or MOV for video.
- For [Kling 3.0 Pro](https://fal.ai/models/fal-ai/kling-video/v3/pro/image-to-video/api), Kling 4.5, Grok, PixVerse V7, MiniMax H3 and [Happy Horse](https://fal.ai/models/alibaba/happy-horse/image-to-video/api) on fal.ai, crop the first frame to the target shape before generating. These image-to-video endpoints do not take a separate aspect ratio.
- [Happy Horse edits on fal.ai](https://fal.ai/models/alibaba/happy-horse/video-edit/api) take up to five reference images. Use MP4 or MOV with both sides between 320 and 2160 pixels and a ratio from 2:5 to 5:2.

### Add one language model key

The Design Agent, the Flow Agent and AI writing in text nodes share this configuration. With the defaults in a fresh file, fill just the two key fields in any one row.

| Media | Language model | Fill these two fields |
| --- | --- | --- |
| APIMart | OpenAI | `APIMART_API_KEY` + `OPENAI_API_KEY` |
| APIMart | Anthropic | `APIMART_API_KEY` + `ANTHROPIC_API_KEY` |
| fal.ai | OpenAI | `FAL_KEY` + `OPENAI_API_KEY` |
| fal.ai | Anthropic | `FAL_KEY` + `ANTHROPIC_API_KEY` |

To set everything explicitly, use one of these four-line examples. Replace the sample keys with your own. The first line in either example can be swapped for the other media key.

```dotenv
APIMART_API_KEY=your-apimart-key
OPENAI_API_KEY=your-openai-key
OPENAI_BASE_URL=https://api.openai.com/v1
OPENAI_MODEL=gpt-4o
```

```dotenv
FAL_KEY=your-fal-key
ANTHROPIC_API_KEY=your-anthropic-key
ANTHROPIC_BASE_URL=https://api.anthropic.com
ANTHROPIC_MODEL=claude-sonnet-4-6
```

For a compatible service, set the key, base URL and model ID from **the same service**. Choose a model with tool calling and access on your account. Use the OpenAI group for Chat Completions (include the version path such as `/v1`) or the Anthropic group for Messages (omit the final `/v1/messages`). Use a trusted HTTPS endpoint reachable from Docker. Text nodes reject localhost and private addresses.

These two compatible configurations were also tested with real text-node and Design Agent requests. Use either group with either media key. The values below are examples for those providers. Check that your account can use the named model.

| Service | Key field | Base URL | Model |
| --- | --- | --- | --- |
| DeepSeek via Chat Completions | DeepSeek key in `OPENAI_API_KEY` | `OPENAI_BASE_URL=https://api.deepseek.com/v1` | `OPENAI_MODEL=deepseek-flash` |
| MiniMax via Messages | MiniMax key in `ANTHROPIC_API_KEY` | `ANTHROPIC_BASE_URL=https://api.minimaxi.com/anthropic` | `ANTHROPIC_MODEL=MiniMax-M3` |

**Which key wins?** Personal keys in **Settings → API Keys (BYOK)** take priority over instance defaults for supported requests. If you supply both media keys at the same level, Berryon prefers APIMart when it supports the request. For example, a Seedream 4.5 text-only batch uses fal.ai when available. The queued job keeps its chosen provider. A failed request does not automatically switch providers. The self-host language model order at each level is OpenAI, DeepSeek, then Anthropic. If you already use the separate `DEEPSEEK_API_KEY`, clear it and `OPENAI_API_KEY` before testing Anthropic.

**Interrupted generations.** After a worker restart, running jobs wait for the old heartbeat to expire. For [supported APIMart and fal requests](desktop.md#interrupted-generations), the worker uses the saved ID and original credentials to retrieve the result. Temporary network, download and storage failures return the job to **Queued** with increasing delays for up to 24 hours after acceptance. You can cancel while queued. Check storage space, permissions and the provider's history before using **Retry**, which creates a new billable request.

### Check the setup

- Start with a blank video canvas and [try two text-only prompts](node-flow/quickstart.md#try-one-media-key). The two example models have adapters for both media providers. Other models, editing tools and voices may need a different provider. Some reference workflows require a provider-reachable media URL. A remote service cannot fetch your laptop's localhost.
- With a language model key, ask a text node to write a one-line caption. In Design, ask the Agent for a short creative brief without generating media. If the service rejects the model, check the model ID and your account's access. For authentication errors, compare the active key, base URL and any personal overrides.
- These are real provider requests and can cost money. Billing goes directly to the provider. Self-hosted tasks reserve no Berryon balance. Prompts and required reference media leave your computer when you use an external model.

## Stop, restart and upgrade

Run these commands in a shell without unrelated environment overrides. The setup script clears matching exported configuration names before starting Compose. Direct Compose commands prefer your shell variables.

```sh
docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost ps
docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost stop
docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost start
```

Keep the same directory or Compose project name so Docker reuses the original volumes. Back up the database, media volume and private configuration together before upgrading. Losing `BYOK_ENCRYPTION_KEY` can make saved keys unreadable. Changing only the database password in the file will not update a database that already exists. Avoid volume deletion commands unless you intend to erase all local data.

Let active jobs finish, stop the old stack, update the checkout and rerun setup. The API runs migrations before accepting requests. Do not mix old and new generation workers on one queue.

## Troubleshooting

- **Startup stalls during a download.** Check access to Docker Hub, Debian mirrors and the npm registry from Docker. When memory is tight, try `COMPOSE_PARALLEL_LIMIT=1 sh scripts/setup-selfhost.sh`.
- **Cannot find the code.** Request it once more, then read the API logs for that address. The code is time-limited. Avoid sharing a screenshot of the logs.
- **Configuration contains placeholders.** If you copied the example by hand and have never initialized data, move the unused copy aside and run the script. For an existing installation recover the original secrets from backup.
- **A generation finished at fal.ai but the canvas shows a failure.** Check that Docker can download files from the provider’s media host, including `*.fal.media`. Berryon retries transient image and video downloads up to three attempts using the same result. Check the provider dashboard before starting another generation. A new request can incur another charge.
- **Jobs do not start.** Check the worker logs and provider configuration. Inspect only the relevant service logs and redact credentials, email addresses and media URLs before filing a report.
- **The browser cannot export MP4.** Try a short clip in current desktop Chrome or Edge. Browser codec availability and memory affect export. See the [video guide](node-flow/quickstart.md).
