<div align="center">

# Berryon

### Lovart + TapNow に代わるオープンソースの制作ツール

無限キャンバスでデザインし、テキスト、画像、動画、音声のノードをつないで、カットごとに短編映像を組み立てられます。

[English](../../README.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | **日本語** | [한국어](README.ko.md) | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md)

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL--3.0--only-blue.svg)](../../LICENSE)
[![Commercial License](https://img.shields.io/badge/Enterprise-Commercial_License-black.svg)](../../COMMERCIAL-LICENSE.md)
[![Docker Self-Host](https://img.shields.io/badge/Self--Host-Docker_Compose-2496ED.svg)](../self-hosting.md)

[Berryon Cloud を試す](https://berryon.ai) · [Docker でセルフホスト](../self-hosting.md) · [初めての動画制作](../node-flow/quickstart.md) · [透明な料金比較](https://berryon.ai/compare-pricing)

</div>

## 動画キャンバス（Beta）

ログインしたユーザーは誰でも **New → Video** から動画キャンバスを開けます。テキストノードを画像ノードにつないでキーフレームを設計し、画像を動画ノードにつなぎます。絵コンテでカットを確認し、タイムラインでナレーションと字幕を調整して、ブラウザーから書き出せます。

ノードの編集と接続にはモデルの API キーは不要です。ベータ版では自分でワークフローを組み立てます。**Flow Agent は無効です。** 公式テンプレートの公開と管理には管理者権限が必要です。

![Berryon の動画制作画面にあるノードの接続と映像編集パネル](../assets/oss/node-flow-beta.png)

## Docker でローカル起動

Git、POSIX シェル（`sh`）、Compose v2.20 以降を含む Docker を用意します。Docker を起動し、ターミナルで以下を実行してください。

```sh
git clone https://github.com/Berryon/berryon.git
cd berryon
sh scripts/setup-selfhost.sh
```

スクリプトがランダムなシークレットを生成して `.env.selfhost` に保存し、サービスを起動します。既存の設定は上書きしません。ファイルは非公開で保管し、データと一緒にバックアップしてください。初回はイメージと依存パッケージのダウンロードに時間がかかります。

[localhost:8080](http://localhost:8080) を開き、メールアドレスを入力して認証コードをリクエストします。ローカルの初期設定では、6 桁のコードを API のログで確認できます。ログは公開しないでください。

```sh
docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost logs --tail 60 api
```

ログイン後、[ローカルのサンプル一覧](http://localhost:8080/examples/)から 4 件のサンプルのうち 1 件を選ぶと、元のプロジェクトのコピーがワークスペースに作成されます。API キーなしで編集できます。

新規作成する場合は、**New → Video** でテキストノードを追加し、文章を入力します。**Saved** と表示されたら、**Video → My videos** からプロジェクトを開き直して内容を確認します。

### API キーはいくつ必要ですか？

ローカルでの編集と書き出しにキーは不要です。AI を使う場合は `.env.selfhost` を編集し、`sh scripts/setup-selfhost.sh` を再実行します。生成料金はプロバイダーから請求されます。

- **画像と動画** — `FAL_KEY` または `APIMART_API_KEY` のどちらか 1 つで両方を生成できます。プロバイダーごとの[入力形式と制限](../self-hosting.md#media-model-coverage)をご確認ください。
- **デザイン Agent とテキストノードの AI 機能** — `OPENAI_API_KEY` または `ANTHROPIC_API_KEY` を追加します。新規設定には公式の URL と既定のモデルが入っています。互換サービスの場合はキー、URL、モデル名をまとめて設定してください。

<details>
<summary>fal.ai (<code>FAL_KEY</code>) · 画像 19 モデル、動画 15 モデル</summary>

- **画像** — Nano Banana 2, 2.1, 3, Pro · GPT Image 2, 2.5 Flare, 2.5 Sunburst, 2.6 Flare, 2.6 Sunburst · Seedream 4.5, 5 Lite, 5 Pro, 5.5 · FLUX.2 Pro, FLUX.3 Image, FLUX.3 Image Klein · Kling Image 4.0, Kling Image 4.0 Long Image · Ideogram 4.5
- **動画** — Veo 3.1, 3.1 Fast · Kling 3.0 Pro, 4.5 Preview · Seedance 1.5 Pro, 2.0, 2.0 Fast, 2.5, 2.5 Flash · MiniMax H3 · Grok Imagine Video 1.5 · Happy Horse · MAGI-2 · HappyWan, HappyWan Prime

</details>

<details>
<summary>APIMart (<code>APIMART_API_KEY</code>) · 画像 22 モデル、動画 15 モデル</summary>

- **画像** — Nano Banana 2, 2.1, 3, Pro · GPT Image 2, 2.5 Flare, 2.5 Sunburst, 2.6 Flare, 2.6 Sunburst · Seedream 4.5, 5 Lite, 5 Pro, 5.5 · FLUX.2 Pro, FLUX.3 Image, FLUX.3 Image Klein · Kling Image 4.0, Kling Image 4.0 Long Image · Midjourney v7, v8.1, v8.2 · GPT Image 1.5
- **動画** — Veo 3.1, 3.1 Fast · Kling 3.0 Pro, 4.5 Preview · Seedance 1.5 Pro, 2.0, 2.0 Fast, 2.5, 2.5 Flash · MiniMax H3 · Grok Imagine Video 1.5 · Happy Horse · MAGI-2 · HappyWan, HappyWan Prime

GPT Image 1.5 と Seedance 1.5 Pro は旧 API を使用します。お使いのアカウントで利用できるかご確認ください。

</details>

[4 つの組み合わせ、設定例、アップグレード時の注意点](../self-hosting.md#provider-keys)

<details>
<summary>起動前に設定を変更する場合</summary>

通常のセットアップの代わりに、リポジトリのルートで以下のコマンドを順に実行します。必要に応じて 1 つ目のコマンドの後に `.env.selfhost` を編集してください。1 つ目のコマンドでキーが自動生成されます。手動で設定する場合はターミナルでキーごとに `openssl rand -hex 32` を実行し、結果だけをファイルに貼り付けてください。`POSTGRES_PASSWORD` と `DATABASE_URL` 内のパスワードは同じにします。

```sh
sh scripts/setup-selfhost.sh --init-only
```

```sh
sh scripts/setup-selfhost.sh
```

</details>

## デザインキャンバス

無限キャンバスで参考画像、ブランド素材、レイアウトを整理できます。モデルを設定すると、デザイン Agent にブランドキットやムードボード、キャンバス上の参考画像を使った別案の作成を依頼できます。

![Berryon のデザインキャンバス](../assets/oss/infinite-design-canvas.png)

## モデル、料金、データの流れ

**セルフホスト（BYOK）**　**Settings → API Keys (BYOK)** に自分のキーを登録します。モデルの利用料は提供元に直接支払い、Berryon のプラットフォーム手数料はかかりません。インフラの費用は利用者負担です。

**Berryon Cloud**　提供元の料金に **20%** の手数料を加えた金額を前払い残高から差し引きます。一括実行の前に見積額を確認してください。キューを停止しても送信済みの処理には料金が発生する場合があります。

**データの流れ**　Docker の初期設定ではプロジェクトを PostgreSQL に、メディアを RustFS に保存します。外部モデルの利用時には、処理に必要なプロンプトと参考素材が提供元に送られます。

**書き出し**　MP4 にはデスクトップ版の Chrome または Edge を推奨します。ブラウザーが必要な H.264 または AAC に対応していない場合は、WebM で書き出すことがあります。

![セルフホスト版のプロバイダー設定](../assets/oss/selfhost-byok-settings.png)

## アーキテクチャ

Docker で 5 つのサービスが動作します。Caddy は Web アプリを配信し、API とメディアへのリクエストを転送します。API とワーカーは PostgreSQL と S3 互換ストレージを共有します。

| パッケージ / アプリ | 役割 |
| :--- | :--- |
| `apps/web` | React 19 + React Router v8 UI、tldraw 無限キャンバス、Node Flow・ストーリーボード UI、BYOK 設定 |
| `apps/api` | Hono REST/SSE API, Drizzle ORM, Better Auth, AES-256-GCM (BYOK) |
| `apps/worker` | セルフホスト用の生成ジョブキュー処理および RustFS / S3 へのメディア永続化ワーカー |
| `packages/shared` | 共通 Zod スキーマ、残高・料金計算ロジック、モデル機能カタログ |
| `packages/generation-core` | APIMart / fal.ai 共通のリクエストおよび精算コントラクト |

## ローカル モノレポ開発

Node.js 24 · pnpm 12.5.1

ローカル開発では [API](../../apps/api/.env.example) と [Web](../../apps/web/.env.example) のサンプルを参考に環境変数を設定し、3 つの開発プロセスを別々のターミナルで起動してください。

```bash
corepack enable
corepack pnpm@12.5.1 install
pnpm docker:up          # ローカル PostgreSQL を起動
pnpm db:migrate
pnpm dev:api            # Hono API を起動
pnpm dev:web            # React Router Web アプリを起動
pnpm dev:worker         # セルフホスト生成ワーカーを起動
```

## ライセンスと商用利用

Berryon は [AGPL-3.0-only](../../LICENSE) または [DUMBOTECH LTD](https://berryon.ai/enterprise) の[商用ライセンス](../../COMMERCIAL-LICENSE.md)で利用できます。商用ライセンスのお問い合わせ先は `enterprise@berryon.ai` です。外部からの貢献には [CLA](../../CLA.md) への同意が必要です。

<sub>Berryon は Lovart および TapNow と提携していない独立したプロジェクトです。</sub>
