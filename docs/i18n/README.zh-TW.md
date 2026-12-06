<div align="center">

# Berryon

### 開源、可自託管的 Lovart + Libtv 統一替代方案*

**雙畫布 AI 創作工作台：無限設計 Agent 畫布 + 視覺化 Node Flow 與分鏡管線 —— 支援 BYOK 自帶金鑰與完整資料主權**

[English](../../README.md) | [简体中文](README.zh-CN.md) | **繁體中文** | [日本語](README.ja.md) | [한국어](README.ko.md) | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md)

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL--3.0--only-blue.svg)](../../LICENSE)
[![Commercial License](https://img.shields.io/badge/Enterprise-Commercial_License-black.svg)](../../COMMERCIAL-LICENSE.md)
[![Docker Self-Host](https://img.shields.io/badge/Self--Host-Docker_Compose-2496ED.svg)](#3-分鐘-docker-compose-自託管快速啟動)

[官網](https://berryon.ai) · [透明定價對比](https://berryon.ai/compare-pricing) · [企業版授權](https://berryon.ai/enterprise) · [快速啟動](#3-分鐘-docker-compose-自託管快速啟動)

</div>

---

## 為什麼選擇 Berryon？

現今的 AI 視覺與影音團隊常被迫在兩個割裂的閉源 SaaS 工具之間來回切換：一端是面向創意設計的 **AI 無限畫布**（如 Lovart），另一端是面向影片分鏡與工作流編排的 **節點流／故事板工具**（如 Libtv），同時還得負擔高昂的席位月費、到期點數與資產鎖定風險。

**Berryon 將這兩種創作範式整合於單一開源工作台**。透過 Docker Compose，你只需 3 分鐘即可在自有伺服器完成部署，接上自己的 API Key（BYOK），享有 **0% 平台抽成**。

| 能力維度 | 閉源 SaaS 工具（Lovart / Libtv） | **Berryon 開源版** |
| :--- | :--- | :--- |
| **無限設計 Agent 畫布** | 閉源獨立產品 | **原生內建**（`/canvas/:id` — tldraw + AI 設計 Agent、Brand Kits、情緒板、Skill 技能包） |
| **Node Flow 與分鏡管線** | 需另購訂閱 | **原生內建**（`/flows/:id` — 視覺化 DAG + Flow Agent 自動規劃器、故事板、批次佇列、時間軸） |
| **部署與資料主權** | 僅限官方雲端 | **Docker Compose 自託管**（PostgreSQL + RustFS S3 相容物件儲存） |
| **API 金鑰與計費** | 席位訂閱 + 點數月底歸零 | **BYOK（$0 平台費）** 或雲端 PAYG 按量付費（`1 點 = $0.01 USD`，永不過期） |
| **原始碼與客製擴展** | 閉源不可修改 | **AGPL-3.0-only 開源** + 支援企業商業閉源授權 |

---

## 實機展示（本地 Docker 開源版實拍）

> 以下截圖皆直接擷取自本地運行的 **5 容器開源 Docker Compose 部署環境**（`http://localhost:8080`）。

### 1. 無限設計 Agent 畫布 *(Lovart 開源替代)*

透過自然語言與設計 Agent 協作，一鍵調用 **Skill 技能包**、**Brand Kit 品牌規範**、**Moodboard 情緒板** 與 `@` 畫布元素參照。Agent 會自動規劃拍攝角度與構圖、呼叫生圖／生影模型、將資產存入本地 **RustFS / S3**，並直接排版置入畫布。

![本地 Docker 開源版中的無限設計 Agent 畫布](../assets/oss/infinite-design-canvas.png)

### 2. 視覺化 Node Flow 與 Flow Agent *(Libtv 開源替代)*

用自然語言描述多鏡頭商業短片企劃，**Flow Agent** 便能自動建構並串接可執行工作流（`創意簡報 Brief -> 關鍵幀圖像節點 -> 影片鏡頭節點 -> 配音音訊節點`），並內建 **Storyboard 故事板**、**一致性工具**、**批次佇列** 與 **Timeline 時間軸**。

![本地 Docker 開源版中的視覺化 Node Flow 與 Flow Agent](../assets/oss/node-flow-agent.png)

### 3. BYOK 自帶金鑰與儲存可見性

於設定面板的 4 張精簡卡片儲存個人金鑰——**OpenAI 相容協定**（OpenAI、DeepSeek、OpenRouter、Ollama）、**Anthropic 相容協定**（Claude、MiniMax）、**APIMart** 與 **fal.ai**，靜態狀態下皆經 **AES-256-GCM** 加密保存。使用者金鑰會優先覆寫 `.env.selfhost` 伺服器預設值，介面同步標示 **Self-Host Mode** 與 **S3 / RustFS** 狀態。

![本地 Docker 開源版中的 BYOK 設定面板](../assets/oss/selfhost-byok-settings.png)

### 4. 透明成本定價

直接並列比較上游模型供應商牌價與 Berryon 雲端按量計費（`1 點 = $0.01 USD + 5.5% + $0.40/次加值`，點數永不失效）；或透過 Docker + BYOK 自託管享有 **$0.00 平台手續費**，於 Nano Banana 2 與 Pro 相較公開年費訂閱方案可節省 **3.6x–8.4x** 成本。

![本地 Docker 開源版中的透明定價頁面](../assets/oss/transparent-pricing.png)

---

## 系統架構

Berryon 採用 **pnpm workspaces** 與 **Turborepo** 建置，Docker Compose 自託管堆疊於 `:8080` Caddy 閘道後方運行 **5 個容器服務**：

```text
瀏覽器 (:8080)
   │
   ▼
┌──────────────────────────────┐
│  web (React 19 + Caddy)      │  ── 靜態 SPA/SSR + 反向代理 (/api/*, /media/*)
└───────┬─────────────┬────────┘
        │ /api/*      │ /media/*
        ▼             ▼
┌──────────────┐  ┌─────────────────────────────┐
│  api (Hono)  │  │  s3 (RustFS 1.0.7 S3, :9000)│
└──────┬───────┘  └──────────────▲──────────────┘
       │                         │
       ▼                         │
┌──────────────────┐    ┌────────┴─────────┐
│ postgres (PG 16) │◄───│  worker (Node)   │
└──────────────────┘    └──────────────────┘
   任務、點數、加密 BYOK    APIMart / fal.ai 輪詢與媒體寫入
```

| 套件 / 應用 | 職責說明 |
| :--- | :--- |
| `apps/web` | React 19 + React Router v8 介面、tldraw 無限畫布、Node Flow 與故事板 UI、BYOK 設定頁 |
| `apps/api` | Hono REST/SSE API、Drizzle ORM、Better Auth 驗證、AES-256-GCM BYOK 金鑰庫、Agent 與 Flow 規劃器 |
| `apps/worker` | 自託管生成任務消費端與媒體儲存寫入器，直接寫入 RustFS / S3 |
| `packages/shared` | 共用 Zod Schema、點數與定價計算、模型規格目錄 |
| `packages/generation-core` | 支援 APIMart 與 fal.ai 的統一生成與結算合約 |

---

## 3 分鐘 Docker Compose 自託管快速啟動

### 前置需求

- **Docker Engine** 與 **Docker Compose v2**（`docker compose version`）
- **極簡雙金鑰配置（1 組媒體金鑰 + 1 組 LLM 金鑰即可啟動）**：
  - **媒體生成（二選一）**：`APIMART_API_KEY` *（主力推薦）* **或** `FAL_KEY`（同時設定時，Berryon 會優先使用 APIMart）
  - **Agent 與 Flow LLM（二選一）**：**OpenAI 相容協定**（`OPENAI_API_KEY` + `OPENAI_BASE_URL` + `OPENAI_MODEL`，支援 DeepSeek、OpenAI、OpenRouter、Ollama）**或** **Anthropic 相容協定**（`ANTHROPIC_API_KEY` + `ANTHROPIC_BASE_URL` + `ANTHROPIC_MODEL`，支援 Claude、MiniMax）

### 1. 複製專案與設定環境變數

```bash
git clone https://github.com/Berryon/berryon.git
cd berryon
cp .env.selfhost.example .env.selfhost
```

編輯 `.env.selfhost` 並填入安全密鑰與極簡媒體 + LLM API Key：

執行 `openssl rand -hex 32` 產生隨機十六進位密碼。將同一輸出填入 `POSTGRES_PASSWORD` 和 `DATABASE_URL` 的密碼位置。

```bash
# 必填安全與物件儲存密鑰
POSTGRES_PASSWORD=change-me-strong-password
DATABASE_URL=postgresql://berryon:change-me-strong-password@postgres:5432/berryon
BETTER_AUTH_SECRET=$(openssl rand -hex 32)
BYOK_ENCRYPTION_KEY=$(openssl rand -hex 32)
S3_ACCESS_KEY_ID=berryon-s3-admin
S3_SECRET_ACCESS_KEY=change-me-strong-s3-secret

# 第一步：媒體生成供應商金鑰（二選一；同時設定時優先 APIMart）
APIMART_API_KEY=sk-...
# 或改用 fal.ai：
# FAL_KEY=...

# 第二步：Agent 與 Flow LLM 金鑰（兩種協定二選一）
# 選項一：OpenAI 相容協定（以 DeepSeek 為就緒範例，亦支援 OpenAI / OpenRouter / Ollama）
OPENAI_API_KEY=sk-...
OPENAI_BASE_URL=https://api.deepseek.com
OPENAI_MODEL=deepseek-chat
# 選項二：Anthropic 相容協定（Claude / MiniMax）
# ANTHROPIC_API_KEY=sk-ant-...
# ANTHROPIC_BASE_URL=https://api.anthropic.com
# ANTHROPIC_MODEL=claude-sonnet-4-6
```

> **提示**：保留 `TURNSTILE_SITE_KEY` 與 `RESEND_API_KEY` 為空白時，自託管 API 會直接於容器日誌印出 6 位數登入驗證碼，無須設定網域或外部寄信服務即可立即使用。

### 2. 啟動 5 容器服務堆疊

```bash
docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost up -d --build
```

等待約 20–40 秒完成資料庫遷移與健康檢查後，於瀏覽器開啟：

👉 **[http://localhost:8080](http://localhost:8080)**

1. 點擊 **Sign In** 並輸入任意電子郵件，從 `docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost logs api --tail 30` 取得 6 位數驗證碼登入。
2. 自託管帳號將自動獲得 **10,000 永久本地點數**，且不觸發 Stripe 首購付費牆。
3. 隨時可從 **個人選單 → Settings → API Keys (BYOK)** 新增或覆寫加密的個人供應商金鑰。

---

## 本地 Monorepo 開發調試

若欲於容器外開發與貢獻程式碼（需 **Node 24** 與 **pnpm 12.5.1**）：

```bash
corepack enable
corepack pnpm@12.5.1 install
pnpm docker:up          # 啟動本地 PostgreSQL
pnpm dev:api            # 啟動 Hono API 服務
pnpm dev:web            # 啟動 React Router 前端應用
pnpm dev:worker         # 啟動本地生成 Worker
```

---

## 支援的 AI 供應商

| 類別 | 支援供應商 | 說明 |
| :--- | :--- | :--- |
| **設計 Agent 與 Flow AI (LLM)** | **OpenAI 相容協定**（`OPENAI_API_KEY`：DeepSeek `https://api.deepseek.com` / `deepseek-chat`、OpenAI `gpt-4o`、OpenRouter、Ollama）**或** **Anthropic 相容協定**（`ANTHROPIC_API_KEY`：Claude `claude-sonnet-4-6`、MiniMax `MiniMax-M3`） | 任選一種協定即可；自訂 Base URL 內建 SSRF 驗證，自動封鎖內網／私有 IP |
| **圖像與影片生成** | **APIMart** **或** **fal.ai** *（同時設定時優先使用 APIMart）* | 支援文生圖、影像編輯、圖層拆解、高畫質放大、去背、圖生影、文生影與音訊 |
| **物件儲存** | **RustFS 1.0.7** *（Docker 預設內建）*、AWS S3、Cloudflare R2 | 透過 `S3_ENDPOINT` 與 `S3_PRESIGN_ENDPOINT` 支援各式 S3 相容儲存服務 |

---

## 授權條款與商業使用

Berryon 採用雙重授權模式（Dual-Licensing）：

- **開源授權（[`LICENSE`](../../LICENSE)）**：依 **`AGPL-3.0-only`** 釋出。你可自由於自有基礎架構執行、研究、修改與自託管 Berryon；若對外提供經修改的網路服務，須依 AGPL-3.0 公開對應修改原始碼。
- **商業授權（[`COMMERCIAL-LICENSE.md`](../../COMMERCIAL-LICENSE.md)）**：由 **DUMBOTECH LTD** 提供企業商業授權，供需進行閉源二創、OEM 內嵌或內部私有化系統整合且不採用 AGPL-3.0 傳染條款之企業申請。請洽 **`enterprise@berryon.ai`** 或造訪 [`https://berryon.ai/enterprise`](https://berryon.ai/enterprise)。
- **貢獻者協議（[`CLA.md`](../../CLA.md)）**：所有外部貢獻須簽署 CLA，以維持專案於雙重授權體系下之永續發展。

---

<p align="center">
  <sub>* Lovart 與 Libtv 為各自權利人之註冊商標。Berryon 為獨立開源專案，與上述產品無任何從屬、贊助或背書關係。</sub>
</p>
