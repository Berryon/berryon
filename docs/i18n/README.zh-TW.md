<div align="center">

<img src="../../apps/web/public/web-app-manifest-192x192.png" width="72" height="72" alt="" />

# Berryon

**AI 平面設計與影片製作工作台**

Berryon 是 Lovart + TapNow 的開源替代方案。你可以在無限畫布上設計海報，也可以在節點畫布上串接 AI 模型，逐一製作短片的每個鏡頭。

[體驗 Berryon Cloud](https://berryon.ai) · [用 Docker 在本機執行](#用-docker-在本機執行)

[English](../../README.md) | [简体中文](README.zh-CN.md) | **繁體中文** | [日本語](README.ja.md) | [한국어](README.ko.md) | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md)

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL--3.0--only-blue.svg)](../../LICENSE)
[![Commercial License](https://img.shields.io/badge/Enterprise-Commercial_License-black.svg)](../../COMMERCIAL-LICENSE.md)
[![Docker Self-Host](https://img.shields.io/badge/Self--Host-Docker_Compose-2496ED.svg)](../self-hosting.md)

</div>

## 用 Berryon 做什麼

### 設計畫布

製作產品海報時，可以把產品照片、品牌標誌和文案放在無限畫布上排版。提供參考圖或一組風格素材，讓設計 Agent 產生不同版本，再把它們並排比較。

![在設計畫布上並排檢視參考圖和設計稿](../assets/oss/infinite-design-canvas.png)

### 影片畫布（Beta）

把文字節點連到圖片節點，用一段描述產生關鍵影格，再把關鍵影格連到影片節點產生鏡頭。在分鏡表中編排鏡頭，在時間軸上加入字幕和配音，最後直接在瀏覽器裡匯出影片。[製作第一部短片](../node-flow/quickstart.md)

![影片畫布上的節點連線和時間軸](../assets/oss/node-flow-beta.png)

## 快速上手

### 使用 Berryon Cloud

[登入 Berryon Cloud](https://berryon.ai) 就能開始創作，無須安裝或自備 API 金鑰。生成費用從預付餘額中扣除，依供應商價格加收 20% 平台費。[查看價格](https://berryon.ai/compare-pricing)

### 用 Docker 在本機執行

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
<summary>fal.ai (<code>FAL_KEY</code>) · 19 款圖片模型，15 款影片模型</summary>

- **圖片** — Nano Banana 2, 2.1, 3, Pro · GPT Image 2, 2.5 Flare, 2.5 Sunburst, 2.6 Flare, 2.6 Sunburst · Seedream 4.5, 5 Lite, 5 Pro, 5.5 · FLUX.2 Pro, FLUX.3 Image, FLUX.3 Image Klein · Kling Image 4.0, Kling Image 4.0 Long Image · Ideogram 4.5
- **影片** — Veo 3.1, 3.1 Fast · Kling 3.0 Pro, 4.5 Preview · Seedance 1.5 Pro, 2.0, 2.0 Fast, 2.5, 2.5 Flash · MiniMax H3 · Grok Imagine Video 1.5 · Happy Horse · MAGI-2 · HappyWan, HappyWan Prime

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

使用 Node.js 24 和 pnpm 12.5.1。參照 [API](../../apps/api/.env.example) 和 [Web](../../apps/web/.env.example) 範例設定環境檔，然後在專案根目錄執行以下指令。

```sh
corepack enable
corepack pnpm@12.5.1 install
docker compose -f docker-compose.yml up -d --wait db
pnpm db:migrate
```

分別在三個終端機執行 `pnpm dev:api`、`pnpm dev:web` 和 `pnpm dev:worker`。

## 授權條款與商業使用

Berryon 採用 [AGPL-3.0-only](../../LICENSE) 開源授權，也可向 [DUMBOTECH LTD](https://berryon.ai/enterprise) 申請[商業授權](../../COMMERCIAL-LICENSE.md)。商業諮詢請聯絡 `enterprise@berryon.ai`。外部貢獻者須接受[貢獻者授權協議](../../CLA.md)。

<sub>Berryon 是獨立的開源專案，與 Lovart 和 TapNow 無隸屬關係。</sub>
