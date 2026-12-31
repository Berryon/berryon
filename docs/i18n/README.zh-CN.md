<h1 align="center"><img src="../../apps/web/public/web-app-manifest-192x192.png" width="42" height="42" alt="" /> Berryon</h1>

<div align="center">

**Lovart + TapNow 的开源替代方案**

在无限画布上做品牌视觉，在视频画布上逐镜制作短片和短剧。

**[体验 Berryon Cloud](https://berryon.ai/zh-CN)**　·　**[用 Docker 在本地运行](#用-docker-在本地运行)**　·　**[观看演示（1:41）](https://berryon.ai/home-v2/demo/berryon-demo-zh-CN.mp4)**

<a href="https://berryon.ai/home-v2/demo/berryon-demo-zh-CN.mp4"><img src="../assets/oss/product-demo-zh-CN.webp" width="100%" alt="Berryon 产品演示：一张小狗照片，在设计画布上变成一套开业物料，在视频画布上变成一部短片" /></a>

<sub>画面录自真实产品，剪掉了等待时间。创作台和两块画布都在这个仓库里，模板库属于 Berryon Cloud。</sub>

[English](../../README.md) | **简体中文** | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | [한국어](README.ko.md) | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md)

</div>

## 用 Berryon 做什么

### 设计画布 · 从一张产品照到一套品牌视觉

**MONO · 银色系列**　[看品牌设计过程 ↗](https://berryon.ai/zh-CN#design)

从一张耳机照片开始，让 **设计 Agent** 尝试三种布光，把结果并排放在画布上。选好光线后，再单独打磨耳罩的金属细节，把产品主图、佩戴人像和特写排成一张提案板。

![设计画布上的 MONO 耳机主图、佩戴人像和产品细节](../assets/oss/design-canvas.webp)

### 视频画布（Beta） · 从分镜到成片

**盛夏一击**　▶ [播放 5 秒短片](https://berryon.ai/home-v2/studio/ball.mp4) · [制作第一部短片](../node-flow/quickstart.md)

先用 **1.25 秒** 拍打者的眼神，再切到全景，用 **3.75 秒** 完成挥棒。把文字、关键帧和视频节点连起来，也可以让 Agent 帮你加镜头，再到剪辑台调整切点。加好字幕或配音，就能直接在浏览器里导出 MP4。

![视频画布上相连的《盛夏一击》文字、关键帧和两个视频镜头](../assets/oss/video-canvas.webp)

## 快速上手

### 使用 Berryon Cloud（最快上手推荐）

如果不想折腾 Docker、对象存储或申请多家模型密钥，可以直接使用官方托管的 **[Berryon Cloud](https://berryon.ai/zh-CN)**——打开浏览器就能用，透明按量计费：

- **0 元月费、余额永不过期** — 打开浏览器即可按量使用，无强制月度订阅，也不存在月底清零的积分池。
- **生成前明码标出美元报价** — 统一按供应商 API 公开价 + 20% 透明平台费结算，告别黑盒积分换算。
- **单余额覆盖 35+ 主流生图与视频模型** — Nano Banana 2/3、GPT Image 2.6、Seedream 5.5、FLUX.2/3、Seedance 2.5/2.6、Veo 3.1、Kling、HappyWan 一站直用，无需逐家开户。
- **免运维托管与失败自动退款** — 托管媒体存储与异步生成队列，生成失败自动退回余额。

#### 单次实测价格对比（2026 年 12 月公开口径）

| 模型与默认参数 | 自部署 (BYOK) | Berryon Cloud | Lovart Starter ($19/月) | Krea Basic ($9/月) |
| --- | --- | --- | --- | --- |
| Nano Banana 2（2K） | $0.018 | $0.021 | $0.114 | $0.135 |
| GPT Image 2.6（2K 中档） | $0.035 | $0.042 | $0.114 | — |
| Nano Banana 3（2K） | $0.050 | $0.060 | $0.105 | $0.068 |
| Seedream 5.5（2K） | $0.035 | $0.042 | $0.038 | $0.047 |
| Seedance 2.5 Flash（720p · 5 秒） | $0.710 | $0.852 | $0.950 | $1.008 |
| Veo 3.1（720p · 8 秒含音频） | $1.600 | $1.920 | $1.976 | $4.266 |

<sub>注：订阅制画布按当月 100% 耗尽月包积分的理论最低单价折算；若存在未用完过期积分，实际单次成本更高。</sub>

**[体验 Berryon Cloud](https://berryon.ai/zh-CN)** · **[查看完整实时比价](https://berryon.ai/zh-CN/compare-pricing)** · **[2026 主流 AI 画布横评](https://berryon.ai/blog/best-ai-canvas-tools-compared)**

### 用 Docker 在本地运行

[![Docker Self-Host](https://img.shields.io/badge/Self--Host-Docker_Compose-2496ED.svg)](../self-hosting.md)

编辑两种画布、导出作品都不需要 GPU 或 API 密钥。

#### 1. 启动 Berryon

准备好 Git、POSIX Shell（`sh`）和带有 Compose v2.20 或更高版本的 Docker。启动 Docker 后，在终端运行以下命令。

```sh
git clone https://github.com/Berryon/berryon.git
cd berryon
sh scripts/setup-selfhost.sh
```

脚本会生成本地服务所需的密钥，写入 `.env.selfhost` 并启动应用。请勿公开这个文件。

#### 2. 打开示例

打开 [localhost:8080](http://localhost:8080)。在本机会自动登录，无需邮箱或验证码。

打开[本地示例库](http://localhost:8080/examples/)，从四个项目中任选一个创建可编辑的副本。可以先改一改 **Marea** 咖啡海报的标题，或打开太空短片《轨道》，修改一句字幕后导出成片。

#### 3. 开启 AI 生成（可选）

把所需的密钥填入 `.env.selfhost`，再运行 `sh scripts/setup-selfhost.sh`。生图和生视频共用一把密钥。如果还想用设计 Agent 或让 AI 在文本节点里写作，再加一把语言模型密钥。

| 功能 | 每行任选一把密钥 |
| --- | --- |
| 生图和生视频 | `FAL_KEY` 或 `APIMART_API_KEY` |
| 设计 Agent 和 AI 写作 | `OPENAI_API_KEY`、`ANTHROPIC_API_KEY` 或 `DEEPSEEK_API_KEY` |

<details>
<summary>fal.ai (<code>FAL_KEY</code>) · 19 款图片模型，16 款视频模型</summary>

- **图片** — Nano Banana 2, 2.1, 3, Pro · GPT Image 2, 2.5 Flare, 2.5 Sunburst, 2.6 Flare, 2.6 Sunburst · Seedream 4.5, 5 Lite, 5 Pro, 5.5 · FLUX.2 Pro, FLUX.3 Image, FLUX.3 Image Klein · Kling Image 4.0, Kling Image 4.0 Long Image · Ideogram 4.5
- **视频** — Veo 3.1, 3.1 Fast · Kling 3.0 Pro, 4.5 Preview · Seedance 1.5 Pro, 2.0, 2.0 Fast, 2.5, 2.5 Flash · MiniMax H3 · Grok Imagine Video 1.5 · Happy Horse · MAGI-2 · HappyWan, HappyWan Prime · Meta Muse Video 2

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

先启动支持 Compose v2.20+ 的 Docker 环境（可用 OrbStack）。使用 Node.js 24 和 pnpm 12.5.1，然后在仓库根目录运行以下命令。

```sh
corepack enable
corepack pnpm@12.5.1 install
pnpm dev
```

`pnpm dev` 会按需复制 [API](../../apps/api/.env.example) 和 [Web](../../apps/web/.env.example) 示例环境文件，在尚未就绪时用 Docker 启动 PostgreSQL 和 RustFS 对象存储，执行数据库迁移，并同时启动 API、Web 应用和生成 Worker。示例配置会以本地 Dev User 身份自动登录并配置本地媒体存储，因此上传图片和显示媒体都无需手动设置。打开终端中 Portless 输出的 Web 地址即可。

## 开源协议与商业授权

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL--3.0--only-blue.svg)](../../LICENSE)
[![Commercial License](https://img.shields.io/badge/Enterprise-Commercial_License-black.svg)](../../COMMERCIAL-LICENSE.md)

Berryon 采用 [AGPL-3.0-only](../../LICENSE) 开源许可，也可向 [DUMBOTECH LTD](https://berryon.ai/enterprise) 申请[商业授权](../../COMMERCIAL-LICENSE.md)。商业咨询请联系 `enterprise@berryon.ai`。外部贡献者须接受[贡献者许可协议](../../CLA.md)。

<sub>Berryon 是独立的开源项目，与 Lovart 和 TapNow 无隶属关系。</sub>
