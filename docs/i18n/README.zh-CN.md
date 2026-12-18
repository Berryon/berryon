<div align="center">

<img src="../../apps/web/public/web-app-manifest-192x192.png" width="72" height="72" alt="" />

# Berryon

**AI 平面设计与视频制作工作台**

Berryon 是 Lovart + TapNow 的开源替代方案。你可以在无限画布上设计海报，也可以在节点画布上连接 AI 模型，逐个镜头制作短片。

[体验 Berryon Cloud](https://berryon.ai) · [用 Docker 在本地运行](#用-docker-在本地运行)

[English](../../README.md) | **简体中文** | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | [한국어](README.ko.md) | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md)

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL--3.0--only-blue.svg)](../../LICENSE)
[![Commercial License](https://img.shields.io/badge/Enterprise-Commercial_License-black.svg)](../../COMMERCIAL-LICENSE.md)
[![Docker Self-Host](https://img.shields.io/badge/Self--Host-Docker_Compose-2496ED.svg)](../self-hosting.md)

</div>

## 用 Berryon 做什么

### 设计画布

做一张产品海报时，可以把产品照片、品牌标识和文案放在无限画布上排版。把参考图交给设计 Agent，让它生成多个版本，再把方案并排放在画布上比较。

![在设计画布上并排查看参考图和设计方案](../assets/oss/infinite-design-canvas.png)

### 视频画布（Beta）

把文本节点连到图片节点，用一句描述生成关键帧，再把关键帧连到视频节点生成镜头。在分镜表里编排镜头，在时间轴上加字幕和配音，最后直接在浏览器里导出成片。[制作第一部短片](../node-flow/quickstart.md)

![视频画布上的节点连线和成片时间轴](../assets/oss/node-flow-beta.png)

## 快速上手

### 使用 Berryon Cloud

[登录 Berryon Cloud](https://berryon.ai) 就能开始创作，无需安装或自备 API 密钥。生成费用从预付余额中扣除，按供应商价格加收 20% 平台费。[查看价格](https://berryon.ai/compare-pricing)

### 用 Docker 在本地运行

编辑两种画布、导出作品都不需要 GPU 或 API 密钥。

#### 1. 启动 Berryon

准备好 Git、POSIX Shell（`sh`）和带有 Compose v2.20 或更高版本的 Docker。启动 Docker 后，在终端运行以下命令。

```sh
git clone https://github.com/Berryon/berryon.git
cd berryon
sh scripts/setup-selfhost.sh
```

脚本会生成本地服务所需的密钥，写入 `.env.selfhost` 并启动应用。请勿公开这个文件。

#### 2. 登录并打开示例

打开 [localhost:8080](http://localhost:8080)，输入邮箱并请求登录验证码。在本地 API 日志中查找六位验证码。请勿分享日志。

```sh
docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost logs --tail 60 api
```

登录后，打开[本地示例库](http://localhost:8080/examples/)，从四个项目中任选一个创建可编辑的副本。可以先改一改 **Marea** 咖啡海报的标题，或打开太空短片《轨道》，修改一句字幕后导出成片。

#### 3. 开启 AI 生成（可选）

把所需的密钥填入 `.env.selfhost`，再运行 `sh scripts/setup-selfhost.sh`。生图和生视频共用一把密钥。如果还想用设计 Agent 或让 AI 在文本节点里写作，再加一把语言模型密钥。

| 功能 | 每行任选一把密钥 |
| --- | --- |
| 生图和生视频 | `FAL_KEY` 或 `APIMART_API_KEY` |
| 设计 Agent 和 AI 写作 | `OPENAI_API_KEY` 或 `ANTHROPIC_API_KEY` |

<details>
<summary>fal.ai (<code>FAL_KEY</code>) · 19 款图片模型，15 款视频模型</summary>

- **图片** — Nano Banana 2, 2.1, 3, Pro · GPT Image 2, 2.5 Flare, 2.5 Sunburst, 2.6 Flare, 2.6 Sunburst · Seedream 4.5, 5 Lite, 5 Pro, 5.5 · FLUX.2 Pro, FLUX.3 Image, FLUX.3 Image Klein · Kling Image 4.0, Kling Image 4.0 Long Image · Ideogram 4.5
- **视频** — Veo 3.1, 3.1 Fast · Kling 3.0 Pro, 4.5 Preview · Seedance 1.5 Pro, 2.0, 2.0 Fast, 2.5, 2.5 Flash · MiniMax H3 · Grok Imagine Video 1.5 · Happy Horse · MAGI-2 · HappyWan, HappyWan Prime

</details>

<details>
<summary>APIMart (<code>APIMART_API_KEY</code>) · 22 款图片模型，15 款视频模型</summary>

- **图片** — Nano Banana 2, 2.1, 3, Pro · GPT Image 2, 2.5 Flare, 2.5 Sunburst, 2.6 Flare, 2.6 Sunburst · Seedream 4.5, 5 Lite, 5 Pro, 5.5 · FLUX.2 Pro, FLUX.3 Image, FLUX.3 Image Klein · Kling Image 4.0, Kling Image 4.0 Long Image · Midjourney v7, v8.1, v8.2 · GPT Image 1.5
- **视频** — Veo 3.1, 3.1 Fast · Kling 3.0 Pro, 4.5 Preview · Seedance 1.5 Pro, 2.0, 2.0 Fast, 2.5, 2.5 Flash · MiniMax H3 · Grok Imagine Video 1.5 · Happy Horse · MAGI-2 · HappyWan, HappyWan Prime

</details>

本地部署时，项目保存在 PostgreSQL 中，媒体文件保存在 RustFS 中。调用外部模型时，供应商会收到本次生成所需的提示词和参考素材。你直接向供应商付费，Berryon 不收平台费。

[自部署指南](../self-hosting.md) · [密钥配置示例](../self-hosting.md#provider-keys) · [各模型支持的输入方式](../self-hosting.md#media-model-coverage)

## 参与开发

### 代码结构

| 目录 | 用途 |
| --- | --- |
| `apps/web` | 基于 React 的设计画布和视频画布 |
| `apps/api` | 基于 Hono 的 API，处理身份验证、项目和生成请求 |
| `apps/worker` | 执行生成任务并保存媒体文件 |
| `packages/shared` | 共享数据结构、模型能力与定价 |
| `packages/generation-core` | 供应商请求与结算逻辑 |

### 启动开发环境

使用 Node.js 24 和 pnpm 12.5.1。参照 [API](../../apps/api/.env.example) 和 [Web](../../apps/web/.env.example) 示例配置环境文件，然后在仓库根目录运行以下命令。

```sh
corepack enable
corepack pnpm@12.5.1 install
docker compose -f docker-compose.yml up -d --wait db
pnpm db:migrate
```

分别在三个终端中运行 `pnpm dev:api`、`pnpm dev:web` 和 `pnpm dev:worker`。

## 开源协议与商业授权

Berryon 采用 [AGPL-3.0-only](../../LICENSE) 开源许可，也可向 [DUMBOTECH LTD](https://berryon.ai/enterprise) 申请[商业授权](../../COMMERCIAL-LICENSE.md)。商业咨询请联系 `enterprise@berryon.ai`。外部贡献者须接受[贡献者许可协议](../../CLA.md)。

<sub>Berryon 是独立的开源项目，与 Lovart 和 TapNow 无隶属关系。</sub>
