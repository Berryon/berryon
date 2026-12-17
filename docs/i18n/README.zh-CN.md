<div align="center">

# Berryon

### Lovart + TapNow 的开源替代方案

在无限画布上设计画面，用文本、图片、视频和音频节点串起镜头，剪成一部短片。

[English](../../README.md) | **简体中文** | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | [한국어](README.ko.md) | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md)

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL--3.0--only-blue.svg)](../../LICENSE)
[![Commercial License](https://img.shields.io/badge/Enterprise-Commercial_License-black.svg)](../../COMMERCIAL-LICENSE.md)
[![Docker Self-Host](https://img.shields.io/badge/Self--Host-Docker_Compose-2496ED.svg)](../self-hosting.md)

[体验 Berryon Cloud](https://berryon.ai) · [用 Docker 自部署](../self-hosting.md) · [第一部短片](../node-flow/quickstart.md) · [透明定价对比](https://berryon.ai/compare-pricing)

</div>

## 视频画布（Beta）

所有登录用户都可以通过 **新建 → 视频** 打开节点画布。把文本节点连接到图片节点，规划关键帧，再将图片连接到视频节点。在分镜表中检查镜头，在时间轴上调整配音和字幕，最后用浏览器导出成片。

编辑和连接节点无需模型密钥。Beta 版支持手动搭建工作流，**Flow Agent 暂未开放**。发布和管理官方模板仍需管理员权限。

![Berryon 视频工作区中的节点连线和成片面板](../assets/oss/node-flow-beta.png)

## 在电脑上用 Docker 启动

准备好 Git、POSIX Shell（`sh`）和带 Compose v2.20 或更高版本的 Docker。启动 Docker 后，在终端运行以下命令。

```sh
git clone https://github.com/Berryon/berryon.git
cd berryon
sh scripts/setup-selfhost.sh
```

脚本会生成随机密钥，写入 `.env.selfhost` 并启动服务。已有配置不会被覆盖。请妥善保管此文件，并与数据一同备份。首次构建需要下载镜像和依赖，耗时取决于网络和电脑性能。

打开 [localhost:8080](http://localhost:8080)，输入邮箱并请求登录验证码。默认本地配置会把六位验证码写入 API 日志。请勿公开日志。

```sh
docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost logs --tail 60 api
```

登录后，打开[本地示例库](http://localhost:8080/examples/)，从四个示例中任选一个。工作区会创建一份可编辑的原始示例副本，无需 API 密钥。

要从空白画布开始，选择 **新建 → 视频**，添加文本节点，输入一句话。看到「已保存」后，从 **视频 → 我的视频** 重新打开项目，检查刚才的编辑。

### 最少需要填几个 API 密钥？

本地编辑和导出无需密钥。要使用 AI，修改仓库根目录的 `.env.selfhost`，再运行 `sh scripts/setup-selfhost.sh`。生成费用由供应商收取。

- **生图和生视频** — 填 `FAL_KEY` 或 `APIMART_API_KEY`，一把密钥就能生成图片和视频。两家支持的模型和[输入方式](../self-hosting.md#media-model-coverage)有所不同。
- **设计 Agent 和文本节点的 AI 写作再加一把密钥**。填 `OPENAI_API_KEY` 或 `ANTHROPIC_API_KEY`。新版已预填官方地址和默认模型。使用兼容服务时，同时设置该服务的密钥、接口地址和模型名。

<details>
<summary>fal.ai (<code>FAL_KEY</code>) · 19 款图片模型，15 款视频模型</summary>

- **图片** — Nano Banana 2, 2.1, 3, Pro · GPT Image 2, 2.5 Flare, 2.5 Sunburst, 2.6 Flare, 2.6 Sunburst · Seedream 4.5, 5 Lite, 5 Pro, 5.5 · FLUX.2 Pro, FLUX.3 Image, FLUX.3 Image Klein · Kling Image 4.0, Kling Image 4.0 Long Image · Ideogram 4.5
- **视频** — Veo 3.1, 3.1 Fast · Kling 3.0 Pro, 4.5 Preview · Seedance 1.5 Pro, 2.0, 2.0 Fast, 2.5, 2.5 Flash · MiniMax H3 · Grok Imagine Video 1.5 · Happy Horse · MAGI-2 · HappyWan, HappyWan Prime

</details>

<details>
<summary>APIMart (<code>APIMART_API_KEY</code>) · 22 款图片模型，15 款视频模型</summary>

- **图片** — Nano Banana 2, 2.1, 3, Pro · GPT Image 2, 2.5 Flare, 2.5 Sunburst, 2.6 Flare, 2.6 Sunburst · Seedream 4.5, 5 Lite, 5 Pro, 5.5 · FLUX.2 Pro, FLUX.3 Image, FLUX.3 Image Klein · Kling Image 4.0, Kling Image 4.0 Long Image · Midjourney v7, v8.1, v8.2 · GPT Image 1.5
- **视频** — Veo 3.1, 3.1 Fast · Kling 3.0 Pro, 4.5 Preview · Seedance 1.5 Pro, 2.0, 2.0 Fast, 2.5, 2.5 Flash · MiniMax H3 · Grok Imagine Video 1.5 · Happy Horse · MAGI-2 · HappyWan, HappyWan Prime

GPT Image 1.5 和 Seedance 1.5 Pro 使用旧接口，请先确认账号能否调用。

</details>

<details>
<summary>四项配置示例和旧版升级提示</summary>

在 `.env.selfhost` 里修改已有的行，保留自动生成的本地密钥。下面以 APIMart 和 OpenAI 为例。

```dotenv
APIMART_API_KEY=你的APIMart密钥
OPENAI_API_KEY=你的OpenAI密钥
OPENAI_BASE_URL=https://api.openai.com/v1
OPENAI_MODEL=gpt-4o
```

第一行可以换成 `FAL_KEY`。后三行也可以整组换成 `ANTHROPIC_API_KEY`、`ANTHROPIC_BASE_URL=https://api.anthropic.com` 和 `ANTHROPIC_MODEL=claude-sonnet-4-6`。不使用的密钥请留空。

**旧版用户请先核对地址。** 旧模板的 `OPENAI_BASE_URL` 可能指向 DeepSeek。脚本保留已有配置。使用 OpenAI 官方密钥前，先把地址和模型改回上面的值。使用兼容服务时，请只填对应服务签发的密钥。

</details>

[查看四种组合、兼容接口示例和验证步骤](../self-hosting.md#provider-keys)

<details>
<summary>先配置再启动</summary>

如果想在启动前修改配置，在仓库根目录分两步执行以下命令，中间可编辑 `.env.selfhost`。第一条命令会自动生成密钥。如需手动设置，请在终端为每个密钥单独运行一次 `openssl rand -hex 32`，只将生成结果粘贴到文件中。确保 `POSTGRES_PASSWORD` 与 `DATABASE_URL` 里的密码一致。

```sh
sh scripts/setup-selfhost.sh --init-only
```

```sh
sh scripts/setup-selfhost.sh
```

</details>

## 设计画布

在无限画布上整理参考图、品牌素材和版式。配置模型后，可以让设计 Agent 根据品牌套件、风格库或画布中的参考图生成不同版本。

![Berryon 设计画布](../assets/oss/infinite-design-canvas.png)

## 模型、费用与数据流向

**自部署（BYOK）**　在 **设置 → API 密钥 (BYOK)** 中填入自己的密钥。模型费用直接支付给供应商，Berryon 不收平台费。部署和存储成本由你承担。

**Berryon Cloud**　按供应商价格加收 **20%** 平台费，从预付余额扣除。批量运行前请核对预估费用。停止队列后，已提交的任务仍可能产生费用。

**数据流向**　默认 Docker 配置将项目存入 PostgreSQL，媒体存入 RustFS。调用外部模型时，供应商会收到本次请求所需的提示词和参考素材。

**导出**　建议使用桌面版 Chrome 或 Edge 导出 MP4。如果浏览器缺少所需的 H.264 或 AAC 支持，可能改为导出 WebM。

![自部署版的模型供应商设置](../assets/oss/selfhost-byok-settings.png)

## 系统架构

Docker 默认运行五个服务。Caddy 提供网页并代理 API 和媒体请求，API 和后台任务进程共用 PostgreSQL 与兼容 S3 的对象存储。

| 模块 / 应用 | 职责说明 |
| :--- | :--- |
| `apps/web` | React 19 + React Router v8 UI、tldraw 无限画布、Node Flow 与故事板界面、BYOK 设置页 |
| `apps/api` | Hono REST/SSE API, Drizzle ORM, Better Auth, AES-256-GCM (BYOK) |
| `apps/worker` | 自托管生成任务队列消费者与媒体转存器，直接写入 RustFS / S3 |
| `packages/shared` | 共享 Zod Schema、余额与定价模型、模型能力目录 |
| `packages/generation-core` | 面向 APIMart 与 fal.ai 的统一生成请求与结算契约 |

## 本地 Monorepo 开发调试

Node.js 24 · pnpm 12.5.1

本地开发前，请参照 [API](../../apps/api/.env.example) 和 [Web](../../apps/web/.env.example) 示例配置各自的环境文件。三个开发进程请分别在独立终端中启动。

```bash
corepack enable
corepack pnpm@12.5.1 install
pnpm docker:up          # 启动本地 PostgreSQL
pnpm db:migrate
pnpm dev:api            # 启动 Hono API 服务
pnpm dev:web            # 启动 React Router 前端应用
pnpm dev:worker         # 启动本地生成任务 Worker
```

## 开源协议与企业商业授权

Berryon 采用 [AGPL-3.0-only](../../LICENSE) 开源许可，也可向 [DUMBOTECH LTD](https://berryon.ai/enterprise) 申请[商业授权](../../COMMERCIAL-LICENSE.md)。商业咨询请联系 `enterprise@berryon.ai`。外部贡献者须接受[贡献者许可协议](../../CLA.md)。

<sub>Berryon 是独立的开源项目，与 Lovart 和 TapNow 无隶属关系。</sub>
