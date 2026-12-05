<div align="center">

# Berryon

### Lovart + Libtv のオープンソース＆セルフホスト可能な統合代替ツール*

**デュアルキャンバス AI クリエイティブワークスペース：無限デザイン Agent キャンバス ＋ ビジュアル Node Flow＆ストーリーボード パイプライン — BYOK 対応・完全なデータ主権**

[English](../../README.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | **日本語** | [한국어](README.ko.md) | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md)

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL--3.0--only-blue.svg)](../../LICENSE)
[![Commercial License](https://img.shields.io/badge/Enterprise-Commercial_License-black.svg)](../../COMMERCIAL-LICENSE.md)
[![Docker Self-Host](https://img.shields.io/badge/Self--Host-Docker_Compose-2496ED.svg)](#docker-compose-による-3-分セルフホスト手順)

[公式サイト](https://berryon.ai) · [透明な料金比較](https://berryon.ai/compare-pricing) · [エンタープライズ](https://berryon.ai/enterprise) · [クイックスタート](#docker-compose-による-3-分セルフホスト手順)

</div>

---

## なぜ Berryon なのか？

現在、多くの AI クリエイティブチームは、2 つの分断されたクローズド SaaS を使い分けています。ビジュアル企画・デザイン向けの **AI デザイン Agent キャンバス**（Lovart など）と、マルチショット動画制作向けの **ノード／ストーリーボード パイプライン**（Libtv など）を行き来しながら、月額シート課金・クレジット失効・データロックインを受け入れざるを得ませんでした。

**Berryon はその両方を 1 つのオープンソース・ワークスペースへ統合しました。** Docker Compose を使えば、わずか 3 分で自社サーバーに立ち上げ、ご自身の API キー（BYOK）を使って **プラットフォーム手数料 0%** で運用できます。

| 機能比較 | クローズド SaaS（Lovart / Libtv） | **Berryon Open Source** |
| :--- | :--- | :--- |
| **無限デザイン Agent キャンバス** | 個別のプロプライエタリ製品 | **標準搭載**（`/canvas/:id` — tldraw + AI デザイン Agent、Brand Kits、ムードボード、Skill パック） |
| **Node Flow & ストーリーボード** | 別契約のサブスクリプション | **標準搭載**（`/flows/:id` — ビジュアル DAG + Flow Agent 自動設計、ストーリーボード、バッチキュー、タイムライン） |
| **デプロイとデータ主権** | ベンダーのクラウドのみ | **Docker Compose でセルフホスト可能**（PostgreSQL + RustFS S3 互換ストレージ） |
| **API キーと課金モデル** | 固定席料 ＋ 月末失効クレジット | **BYOK（プラットフォーム手数料 $0）** またはクラウド PAYG 従量課金（`1 クレジット = $0.01 USD`、無期限） |
| **ソースコードと拡張性** | クローズドソース | **AGPL-3.0-only** ＋ 独自商用フォーク向けのエンタープライズライセンス対応 |

---

## 実機スクリーンショット（ローカル Docker オープンソース版）

> 以下のスクリーンショットはすべて、ローカルで稼働中の **5 コンテナ構成 Docker Compose セルフホスト環境**（`http://localhost:8080`）から直接取得した実画面です。

### 1. 無限デザイン Agent キャンバス *(Lovart 代替)*

**Skill パック**、**Brand Kits**、**ムードボード**、およびキャンバス上の `@` 参照を活用し、デザイン Agent と自然言語で対話できます。Agent が構図・ライティング計画から画像/動画モデル実行、ローカル **RustFS / S3** への保存、無限 **tldraw** キャンバスへのレイヤー配置まで一貫して行います。

![ローカル Docker 環境で動作する無限デザイン Agent キャンバス](../assets/oss/infinite-design-canvas.png)

### 2. ビジュアル Node Flow & Flow Agent *(Libtv 代替)*

複数カットで構成される映像ブリーフを自然言語で指示するだけで、**Flow Agent** が実行可能なノードグラフ（`クリエイティブブリーフ -> キーフレーム画像ノード -> 動画ショットノード -> ナレーション音声ノード`）を自動構築します。**ストーリーボード**、**一貫性ツール**、**バッチキュー**、**タイムライン** も統合されています。

![ローカル Docker 環境で動作する Node Flow と Flow Agent](../assets/oss/node-flow-agent.png)

### 3. BYOK（API キー持ち込み）とストレージ可視性

設定モーダルから **DeepSeek**、**Anthropic / MiniMax**、**OpenAI 互換**、**APIMart**、**fal.ai** の個人用 API キーを **AES-256-GCM** で暗号化保存できます。ユーザーごとの BYOK 設定は `.env.selfhost` のサーバー既定値より優先適用され、画面上には **Self-Host Mode** と **S3 / RustFS** ステータスが表示されます。

![ローカル Docker 環境の BYOK 設定画面](../assets/oss/selfhost-byok-settings.png)

### 4. 透明な料金体系

上流モデルの定価と Berryon Cloud PAYG（`1 クレジット = $0.01 USD + 5.5% + $0.40/チャージ`、有効期限なし）を並べて比較でき、Docker セルフホスト＋ BYOK なら **プラットフォーム手数料 $0.00** で利用できます。Nano Banana 2 & Pro では公開年額サブスクリプション比 **3.6x–8.4x 低コスト** を実現しています。

![ローカル Docker 環境の透明な料金比較ページ](../assets/oss/transparent-pricing.png)

---

## アーキテクチャ

Berryon は **pnpm workspaces** と **Turborepo** による TypeScript モノレポで構成され、セルフホスト版は `:8080` の Caddy リバースプロキシ配下で **5 つの Docker サービス** を起動します。

```text
ブラウザ (:8080)
   │
   ▼
┌──────────────────────────────┐
│  web (React 19 + Caddy)      │  ── 静的 SPA/SSR + リバースプロキシ (/api/*, /media/*)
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
   ジョブ・クレジット・BYOK   APIMart / fal.ai ポーリング＆メディア保存
```

| パッケージ / アプリ | 役割 |
| :--- | :--- |
| `apps/web` | React 19 + React Router v8 UI、tldraw 無限キャンバス、Node Flow・ストーリーボード UI、BYOK 設定 |
| `apps/api` | Hono REST/SSE API、Drizzle ORM、Better Auth 認証、AES-256-GCM BYOK ストア、Agent / Flow プランナー |
| `apps/worker` | セルフホスト用の生成ジョブキュー処理および RustFS / S3 へのメディア永続化ワーカー |
| `packages/shared` | 共通 Zod スキーマ、クレジット・料金計算ロジック、モデル機能カタログ |
| `packages/generation-core` | APIMart / fal.ai 共通のリクエストおよび精算コントラクト |
| `apps/generation-runtime` / `apps/media-processor` | マルチテナント・クラウド実行向けの Cloudflare Workflows ランタイム |

---

## Docker Compose による 3 分セルフホスト手順

### 前提条件

- **Docker Engine** および **Docker Compose v2**（`docker compose version`）
- LLM キー 1 つ以上（`ANTHROPIC_API_KEY` / MiniMax、`DEEPSEEK_API_KEY`、または `OPENAI_API_KEY`）とメディア生成キー 1 つ以上（`APIMART_API_KEY` 推奨、または `FAL_KEY`）

### 1. リポジトリ取得と環境変数設定

```bash
git clone https://github.com/Berryon/berryon.git
cd berryon
cp .env.selfhost.example .env.selfhost
```

`.env.selfhost` を開き、セキュリティシークレットと API キーを設定します。

```bash
# 必須シークレット（ランダムな 16 進数文字列を生成）
POSTGRES_PASSWORD=change-me-strong-password
BETTER_AUTH_SECRET=$(openssl rand -hex 32)
BYOK_ENCRYPTION_KEY=$(openssl rand -hex 32)
S3_ACCESS_KEY_ID=berryon-s3-admin
S3_SECRET_ACCESS_KEY=change-me-strong-s3-secret

# LLM キー（無限デザイン Agent & Flow Agent 用）
DEEPSEEK_API_KEY=sk-...
# または Anthropic / MiniMax 互換エンドポイント：
# ANTHROPIC_API_KEY=sk-ant-...
# ANTHROPIC_BASE_URL=https://api.anthropic.com
# ANTHROPIC_MODEL=claude-sonnet-4-6

# メディア生成プロバイダーキー
APIMART_API_KEY=sk-...
FAL_KEY=...
```

> **ヒント**：`TURNSTILE_SITE_KEY` と `RESEND_API_KEY` を空のままにしておくと、セルフホスト API のコンソールログに 6 桁の OTP 認証コードが出力され、外部ドメインやメール送信サービスなしですぐにサインインできます。

### 2. 5 コンテナ構成を起動

```bash
docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost up -d --build
```

DB マイグレーションとヘルスチェック完了まで約 20〜40 秒待ってからアクセスします。

👉 **[http://localhost:8080](http://localhost:8080)**

1. **Sign In** をクリックして任意のメールアドレスを入力し、`docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost logs api --tail 30` に表示される 6 桁 OTP でログインします。
2. セルフホストアカウントには **10,000 ローカル永久クレジット** が自動付与され、Stripe ペイウォールは無効化されます。
3. **プロフィールメニュー → Settings → API Keys (BYOK)** から、ユーザー単位の暗号化 API キーをいつでも追加・上書きできます。

---

## ローカル モノレポ開発

コンテナ外でのコントリビューション・開発（**Node 24** と **pnpm 12.5.1** が必要）：

```bash
corepack enable
corepack pnpm@12.5.1 install
pnpm docker:up          # ローカル PostgreSQL を起動
pnpm dev:api            # Hono API を起動
pnpm dev:web            # React Router Web アプリを起動
pnpm dev:worker         # セルフホスト生成ワーカーを起動
```

---

## 対応プロバイダー

| カテゴリ | 対応プロバイダー | 備考 |
| :--- | :--- | :--- |
| **デザイン Agent & Flow AI (LLM)** | DeepSeek (`deepseek-chat`)、Anthropic (`claude-sonnet-4-6`)、MiniMax (`MiniMax-M3`)、OpenAI 互換エンドポイント | カスタム Base URL にはプライベート IP 等を遮断する SSRF 検証を適用 |
| **画像・動画生成** | **APIMart** *（推奨メイン）*、**fal.ai** *（フォールバック／特化モデル）* | テキスト→画像、画像編集、レイヤー分解、高解像度化、背景透過、画像→動画、音声生成に対応 |
| **オブジェクトストレージ** | **RustFS 1.0.7** *（Docker 既定内蔵）*、AWS S3、Cloudflare R2 | `S3_ENDPOINT` と `S3_PRESIGN_ENDPOINT` 経由で任意の S3 互換バケットを利用可能 |

---

## ライセンスと商用利用

Berryon はデュアルライセンスで提供されています。

- **オープンソースライセンス（[`LICENSE`](../../LICENSE)）**：**`AGPL-3.0-only`** のもとで公開されています。自社インフラでの実行・研究・改変・セルフホストを自由に行えますが、ネットワーク越しに提供する改変版は AGPL-3.0 に基づきソース公開が必要です。
- **商用ライセンス（[`COMMERCIAL-LICENSE.md`](../../COMMERCIAL-LICENSE.md)）**：AGPL-3.0 のコピーレフト義務なしでプロプライエタリな改変、OEM 組込み、クローズドな社内基盤を構築したい法人向けに **DUMBOTECH LTD** が商用ライセンスを提供しています。お問い合わせは **`enterprise@berryon.ai`** または [`https://berryon.ai/enterprise`](https://berryon.ai/enterprise) まで。
- **コントリビューター使用許諾契約（[`CLA.md`](../../CLA.md)）**：外部からのプルリクエストには CLA への同意が必要です。

---

<p align="center">
  <sub>* Lovart および Libtv は各権利所有者の商標です。Berryon は独立したオープンソースプロジェクトであり、これら各社との提携・承認・後援関係はありません。</sub>
</p>
