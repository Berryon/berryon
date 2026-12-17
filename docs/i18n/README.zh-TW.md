<div align="center">

# Berryon

### Lovart + TapNow 的開源替代方案

在無限畫布上設計畫面，用文字、圖片、影片和音訊節點串起鏡頭，剪成一部短片。

[English](../../README.md) | [简体中文](README.zh-CN.md) | **繁體中文** | [日本語](README.ja.md) | [한국어](README.ko.md) | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md)

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL--3.0--only-blue.svg)](../../LICENSE)
[![Commercial License](https://img.shields.io/badge/Enterprise-Commercial_License-black.svg)](../../COMMERCIAL-LICENSE.md)
[![Docker Self-Host](https://img.shields.io/badge/Self--Host-Docker_Compose-2496ED.svg)](../self-hosting.md)

[體驗 Berryon Cloud](https://berryon.ai) · [用 Docker 自行部署](../self-hosting.md) · [第一部短片](../node-flow/quickstart.md) · [透明定價對比](https://berryon.ai/compare-pricing)

</div>

## 影片畫布（Beta）

所有登入者都可以透過 **New → Video** 開啟節點畫布。把文字節點連到圖片節點來規劃關鍵影格，再將圖片連到影片節點。在分鏡表上檢查鏡頭，在時間軸上調整配音和字幕，最後用瀏覽器匯出成片。

編輯和連接節點無需模型金鑰。Beta 版支援手動建立工作流程，**Flow Agent 尚未開放**。發布和管理官方範本仍需管理員權限。

![Berryon 影片工作區中的節點連線與成片面板](../assets/oss/node-flow-beta.png)

## 在電腦上用 Docker 啟動

準備好 Git、POSIX Shell（`sh`）以及含 Compose v2.20 以上版本的 Docker。啟動 Docker 後，在終端機執行以下指令。

```sh
git clone https://github.com/Berryon/berryon.git
cd berryon
sh scripts/setup-selfhost.sh
```

指令碼會產生隨機金鑰，寫入 `.env.selfhost` 並啟動服務。已有的設定不會被覆寫。請妥善保管此檔案，並與資料一同備份。首次建置需要下載映像檔和相依套件，所需時間視網路與電腦效能而定。

開啟 [localhost:8080](http://localhost:8080)，輸入電子郵件地址並要求登入驗證碼。預設的本機設定會將六位數驗證碼寫入 API 記錄，請勿公開這些記錄。

```sh
docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost logs --tail 60 api
```

登入後，開啟[本機範例庫](http://localhost:8080/examples/)，從四個範例中任選一個。工作區會建立一份可編輯的原始範例副本，無需 API 金鑰。

若要從空白畫布開始，請選擇 **New → Video**，新增文字節點並輸入一句話。看到 **Saved** 後，從 **Video → My videos** 重新開啟專案，確認剛才的編輯。

### 最少需要幾把 API 金鑰？

本機編輯和匯出無需金鑰。若要使用 AI，請編輯 `.env.selfhost`，再執行 `sh scripts/setup-selfhost.sh`。生成費用由供應商收取。

- **圖片和影片** — 填入 `FAL_KEY` 或 `APIMART_API_KEY`，一把金鑰就能生成圖片和影片。兩家支援的模型和[輸入方式](../self-hosting.md#media-model-coverage)有所不同。
- **設計 Agent 和文字節點的 AI 寫作再加一把金鑰**。填入 `OPENAI_API_KEY` 或 `ANTHROPIC_API_KEY`。新版已填入官方網址和預設模型。使用相容服務時，請一併設定該服務的金鑰、網址和模型名稱。

<details>
<summary>fal.ai (<code>FAL_KEY</code>) · 19 款圖片模型，15 款影片模型</summary>

- **圖片** — Nano Banana 2, 2.1, 3, Pro · GPT Image 2, 2.5 Flare, 2.5 Sunburst, 2.6 Flare, 2.6 Sunburst · Seedream 4.5, 5 Lite, 5 Pro, 5.5 · FLUX.2 Pro, FLUX.3 Image, FLUX.3 Image Klein · Kling Image 4.0, Kling Image 4.0 Long Image · Ideogram 4.5
- **影片** — Veo 3.1, 3.1 Fast · Kling 3.0 Pro, 4.5 Preview · Seedance 1.5 Pro, 2.0, 2.0 Fast, 2.5, 2.5 Flash · MiniMax H3 · Grok Imagine Video 1.5 · Happy Horse · MAGI-2 · HappyWan, HappyWan Prime

</details>

<details>
<summary>APIMart (<code>APIMART_API_KEY</code>) · 22 款圖片模型，15 款影片模型</summary>

- **圖片** — Nano Banana 2, 2.1, 3, Pro · GPT Image 2, 2.5 Flare, 2.5 Sunburst, 2.6 Flare, 2.6 Sunburst · Seedream 4.5, 5 Lite, 5 Pro, 5.5 · FLUX.2 Pro, FLUX.3 Image, FLUX.3 Image Klein · Kling Image 4.0, Kling Image 4.0 Long Image · Midjourney v7, v8.1, v8.2 · GPT Image 1.5
- **影片** — Veo 3.1, 3.1 Fast · Kling 3.0 Pro, 4.5 Preview · Seedance 1.5 Pro, 2.0, 2.0 Fast, 2.5, 2.5 Flash · MiniMax H3 · Grok Imagine Video 1.5 · Happy Horse · MAGI-2 · HappyWan, HappyWan Prime

GPT Image 1.5 和 Seedance 1.5 Pro 使用舊版 API，請先確認帳號是否有權限使用。

</details>

[四種組合、完整設定範例和升級注意事項](../self-hosting.md#provider-keys)

<details>
<summary>先設定再啟動</summary>

如需在啟動前修改設定，可在儲存庫根目錄分兩步執行以下指令，中間編輯 `.env.selfhost`。第一個指令會自動產生金鑰。如需手動設定，請在終端機為每個金鑰各執行一次 `openssl rand -hex 32`，只將產生的結果貼到檔案中。確認 `POSTGRES_PASSWORD` 與 `DATABASE_URL` 中的密碼一致。

```sh
sh scripts/setup-selfhost.sh --init-only
```

```sh
sh scripts/setup-selfhost.sh
```

</details>

## 設計畫布

在無限畫布上整理參考圖、品牌素材和版面配置。設定模型後，讓設計 Agent 根據品牌套件、情緒板或畫布上的參考圖產生不同版本。

![Berryon 設計畫布](../assets/oss/infinite-design-canvas.png)

## 模型、費用與資料流向

**自行部署（BYOK）**　在 **Settings → API Keys (BYOK)** 中輸入自己的金鑰。模型費用直接支付給供應商，Berryon 不收平台費。部署及儲存成本由你負擔。

**Berryon Cloud**　按供應商價格加收 **20%** 平台費，從預付餘額扣除。批次執行前請確認預估費用。停止佇列後，已提交的工作仍可能產生費用。

**資料流向**　Docker 預設將專案存入 PostgreSQL，媒體存入 RustFS。呼叫外部模型時，供應商會收到該次請求所需的提示詞和參考素材。

**匯出**　建議使用桌面版 Chrome 或 Edge 匯出 MP4。若瀏覽器缺少所需的 H.264 或 AAC 支援，可能改為匯出 WebM。

![自行部署版的供應商設定](../assets/oss/selfhost-byok-settings.png)

## 系統架構

Docker 預設執行五個服務。Caddy 提供網頁並代理 API 和媒體請求，API 和背景工作程序共用 PostgreSQL 與相容於 S3 的物件儲存空間。

| 套件 / 應用 | 職責說明 |
| :--- | :--- |
| `apps/web` | React 19 + React Router v8 介面、tldraw 無限畫布、Node Flow 與故事板 UI、BYOK 設定頁 |
| `apps/api` | Hono REST/SSE API, Drizzle ORM, Better Auth, AES-256-GCM (BYOK) |
| `apps/worker` | 自託管生成任務消費端與媒體儲存寫入器，直接寫入 RustFS / S3 |
| `packages/shared` | 共用 Zod Schema、餘額與定價計算、模型規格目錄 |
| `packages/generation-core` | 支援 APIMart 與 fal.ai 的統一生成與結算合約 |

## 本地 Monorepo 開發調試

Node.js 24 · pnpm 12.5.1

在本機開發前，請參照 [API](../../apps/api/.env.example) 和 [Web](../../apps/web/.env.example) 範例設定各自的環境檔案。三個開發程序請分別在不同的終端機中啟動。

```bash
corepack enable
corepack pnpm@12.5.1 install
pnpm docker:up          # 啟動本地 PostgreSQL
pnpm db:migrate
pnpm dev:api            # 啟動 Hono API 服務
pnpm dev:web            # 啟動 React Router 前端應用
pnpm dev:worker         # 啟動本地生成 Worker
```

## 授權條款與商業使用

Berryon 採用 [AGPL-3.0-only](../../LICENSE) 開源授權，也可向 [DUMBOTECH LTD](https://berryon.ai/enterprise) 申請[商業授權](../../COMMERCIAL-LICENSE.md)。商業諮詢請聯絡 `enterprise@berryon.ai`。外部貢獻者須接受[貢獻者授權協議](../../CLA.md)。

<sub>Berryon 是獨立的開源專案，與 Lovart 和 TapNow 無隸屬關係。</sub>
