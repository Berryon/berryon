<h1 align="center"><img src="../../apps/web/public/web-app-manifest-192x192.png" width="42" height="42" alt="" /> Berryon</h1>

<div align="center">

**Lovart + TapNow 的開源替代方案**

在無限畫布上設計品牌視覺，在影片畫布上逐鏡製作短片和短劇。

**[體驗 Berryon Cloud](https://berryon.ai/zh-CN)**　·　**[用 Docker 在本機執行](#用-docker-在本機執行)**　·　[播放 5 秒短片](https://berryon.ai/home-v2/studio/ball.mp4)

<a href="https://berryon.ai/zh-CN#design"><img src="../assets/oss/mono-silver.webp" width="49%" alt="MONO · 銀色系列" /></a>
<a href="https://berryon.ai/home-v2/studio/ball.mp4"><img src="../assets/oss/summer-swing.webp" width="49%" alt="盛夏一擊" /></a>

[English](../../README.md) | [简体中文](README.zh-CN.md) | **繁體中文** | [日本語](README.ja.md) | [한국어](README.ko.md) | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md)

</div>

## 用 Berryon 做什麼

### 設計畫布 · 從一張產品照到一套品牌視覺

**MONO · 銀色系列**　[看品牌設計過程 ↗](https://berryon.ai/zh-CN#design)

從一張耳機照片開始，請 **設計 Agent** 嘗試三種打光方式，把結果並排比較。選好光線後，細修耳罩的金屬質感，再把產品主圖、配戴照和特寫排成一張提案板。

![設計畫布上的 MONO 耳機主圖、配戴照與產品細節](../assets/oss/design-canvas.webp)

### 影片畫布（Beta） · 從分鏡到成片

**盛夏一擊**　▶ [播放 5 秒短片](https://berryon.ai/home-v2/studio/ball.mp4) · [製作第一部短片](../node-flow/quickstart.md)

先用 **1.25 秒** 捕捉打者的眼神，再切到全景，用 **3.75 秒** 完成揮棒。串接文字、關鍵影格和影片節點，在分鏡表上確認順序，在時間軸上調整剪接點。加上字幕或配音，就能在瀏覽器匯出 MP4。

![《盛夏一擊》的關鍵影格、影片節點與雙鏡頭時間軸](../assets/oss/video-canvas.webp)

## 快速上手

### 使用 Berryon Cloud

新帳號可獲得 1 美元額度，開啟瀏覽器就能使用，無須訂閱或自備金鑰。生成前可查看報價，費用從預付餘額扣除，依供應商 API 價格加收 20% 平台費。 [體驗 Berryon Cloud](https://berryon.ai/zh-CN) · [查看價格](https://berryon.ai/compare-pricing)

### 用 Docker 在本機執行

[![Docker Self-Host](https://img.shields.io/badge/Self--Host-Docker_Compose-2496ED.svg)](../self-hosting.md)

編輯兩種畫布和匯出作品都不需要 GPU 或 API 金鑰。

#### 1. 啟動 Berryon

準備好 Git、POSIX Shell（`sh`）及含 Compose v2.20 或更新版本的 Docker。啟動 Docker 後，在終端機執行以下指令。

```sh
git clone https://github.com/Berryon/berryon.git
cd berryon
sh scripts/setup-selfhost.sh
```

指令碼會產生本機服務需要的金鑰，寫入 `.env.selfhost` 並啟動應用程式。請勿公開這個檔案。

#### 2. 登入並開啟範例

開啟 [localhost:8080](http://localhost:8080)，輸入電子郵件地址並索取登入驗證碼。在本機 API 記錄中找到六位數驗證碼。請勿分享記錄。

```sh
docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost logs --tail 60 api
```

登入後，開啟[本機範例庫](http://localhost:8080/examples/)，從四個專案中任選一個建立可編輯的副本。可以先修改 **Marea** 咖啡海報的標題，或開啟太空短片《軌道》，修改一句字幕後匯出影片。

#### 3. 啟用 AI 生成（選用）

把需要的金鑰填入 `.env.selfhost`，再執行 `sh scripts/setup-selfhost.sh`。生成圖片和影片共用一把金鑰。如果還想使用設計 Agent 或在文字節點中用 AI 寫作，再加一把語言模型金鑰。

| 功能 | 每列任選一把金鑰 |
| --- | --- |
| 生成圖片和影片 | `FAL_KEY` 或 `APIMART_API_KEY` |
| 設計 Agent 和 AI 寫作 | `OPENAI_API_KEY` 或 `ANTHROPIC_API_KEY` |

<details>
<summary>fal.ai (<code>FAL_KEY</code>) · 19 款圖片模型，16 款影片模型</summary>

- **圖片** — Nano Banana 2, 2.1, 3, Pro · GPT Image 2, 2.5 Flare, 2.5 Sunburst, 2.6 Flare, 2.6 Sunburst · Seedream 4.5, 5 Lite, 5 Pro, 5.5 · FLUX.2 Pro, FLUX.3 Image, FLUX.3 Image Klein · Kling Image 4.0, Kling Image 4.0 Long Image · Ideogram 4.5
- **影片** — Veo 3.1, 3.1 Fast · Kling 3.0 Pro, 4.5 Preview · Seedance 1.5 Pro, 2.0, 2.0 Fast, 2.5, 2.5 Flash · MiniMax H3 · Grok Imagine Video 1.5 · Happy Horse · MAGI-2 · HappyWan, HappyWan Prime · Meta Muse Video 2

</details>

<details>
<summary>APIMart (<code>APIMART_API_KEY</code>) · 22 款圖片模型，15 款影片模型</summary>

- **圖片** — Nano Banana 2, 2.1, 3, Pro · GPT Image 2, 2.5 Flare, 2.5 Sunburst, 2.6 Flare, 2.6 Sunburst · Seedream 4.5, 5 Lite, 5 Pro, 5.5 · FLUX.2 Pro, FLUX.3 Image, FLUX.3 Image Klein · Kling Image 4.0, Kling Image 4.0 Long Image · Midjourney v7, v8.1, v8.2 · GPT Image 1.5
- **影片** — Veo 3.1, 3.1 Fast · Kling 3.0 Pro, 4.5 Preview · Seedance 1.5 Pro, 2.0, 2.0 Fast, 2.5, 2.5 Flash · MiniMax H3 · Grok Imagine Video 1.5 · Happy Horse · MAGI-2 · HappyWan, HappyWan Prime

</details>

自行部署時，專案儲存在 PostgreSQL，媒體檔案儲存在 RustFS。呼叫外部模型時，供應商會收到該次生成所需的提示詞與參考素材。你直接向供應商付費，Berryon 不收平台費。

[自行部署指南](../self-hosting.md) · [金鑰設定範例](../self-hosting.md#provider-keys) · [各模型支援的輸入方式](../self-hosting.md#media-model-coverage)

## 參與開發

### 程式碼結構

| 目錄 | 用途 |
| --- | --- |
| `apps/web` | 以 React 建置的設計畫布和影片畫布 |
| `apps/api` | 以 Hono 建置的 API，處理身分驗證、專案與生成請求 |
| `apps/worker` | 執行生成任務並儲存媒體檔案 |
| `packages/shared` | 共用資料結構、模型功能與定價 |
| `packages/generation-core` | 供應商請求與結算邏輯 |

### 啟動開發環境

先啟動支援 Compose v2.20+ 的 Docker 環境（可用 OrbStack）。使用 Node.js 24 和 pnpm 12.5.1，然後在專案根目錄執行以下指令。

```sh
corepack enable
corepack pnpm@12.5.1 install
pnpm dev
```

`pnpm dev` 會視需要複製 [API](../../apps/api/.env.example) 和 [Web](../../apps/web/.env.example) 範例環境檔，在尚未就緒時用 Docker 啟動 PostgreSQL 與 RustFS 物件儲存，執行資料庫遷移，並同時啟動 API、Web 應用程式與生成 Worker。範例設定會以本機 Dev User 身分自動登入並設定本機媒體儲存，因此上傳圖片與顯示媒體都無需手動設定。開啟終端機中 Portless 顯示的 Web 網址即可。

## 授權條款與商業使用

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL--3.0--only-blue.svg)](../../LICENSE)
[![Commercial License](https://img.shields.io/badge/Enterprise-Commercial_License-black.svg)](../../COMMERCIAL-LICENSE.md)

Berryon 採用 [AGPL-3.0-only](../../LICENSE) 開源授權，也可向 [DUMBOTECH LTD](https://berryon.ai/enterprise) 申請[商業授權](../../COMMERCIAL-LICENSE.md)。商業諮詢請聯絡 `enterprise@berryon.ai`。外部貢獻者須接受[貢獻者授權協議](../../CLA.md)。

<sub>Berryon 是獨立的開源專案，與 Lovart 和 TapNow 無隸屬關係。</sub>
