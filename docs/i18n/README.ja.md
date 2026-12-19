<h1 align="center"><img src="../../apps/web/public/web-app-manifest-192x192.png" width="42" height="42" alt="" /> Berryon</h1>

<div align="center">

**Lovart + TapNow に代わるオープンソースの制作ツール**

無限キャンバスでブランドビジュアルをデザインし、動画キャンバスで短編映画やショートドラマを一カットずつ制作できます。

**[Berryon Cloud を試す](https://berryon.ai/ja)**　·　**[Docker でローカル実行](#docker-でローカル実行)**　·　[5 秒の短編を再生](https://berryon.ai/home-v2/studio/ball.mp4)

<a href="https://berryon.ai/ja#design"><img src="../assets/oss/mono-silver.webp" width="49%" alt="MONO · シルバーコレクション" /></a>
<a href="https://berryon.ai/home-v2/studio/ball.mp4"><img src="../assets/oss/summer-swing.webp" width="49%" alt="真夏の一打" /></a>

[English](../../README.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | **日本語** | [한국어](README.ko.md) | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md)

</div>

## Berryon でできること

### デザインキャンバス · 商品写真から広告ビジュアルへ

**MONO · シルバーコレクション**　[制作過程を見る ↗](https://berryon.ai/ja#design)

ヘッドホンの写真を 1 枚置き、**デザインエージェント**に 3 通りの照明を試してもらいます。並べて光の当たり方を選び、イヤーカップの金属の質感を調整。商品写真、着用写真、細部のアップを 1 枚の提案ボードにまとめます。

![MONO の商品写真と着用イメージを配置したデザインキャンバス](../assets/oss/design-canvas.webp)

### 動画キャンバス（ベータ版） · 絵コンテから短編映画へ

**真夏の一打**　▶ [5 秒の短編を再生](https://berryon.ai/home-v2/studio/ball.mp4) · [初めての動画制作](../node-flow/quickstart.md)

打者の目元を **1.25 秒** 映し、引きのカットに切り替えて **3.75 秒** でスイングを見せます。テキスト、キーフレーム、動画のノードをつなぎ、絵コンテで順序を確認。タイムラインでカットを調整し、字幕やナレーションを加えてブラウザから MP4 を書き出せます。

![『真夏の一打』のノードと 2 カットのタイムライン](../assets/oss/video-canvas.webp)

## はじめに

### Berryon Cloud を使う

新規登録で 1 米ドル分のクレジットが付きます。サブスクリプションも API キーも不要です。生成前に料金を確認できます。プロバイダーの API 料金に 20% の手数料を加えた金額が前払い残高から引かれます。 [Berryon Cloud を試す](https://berryon.ai/ja) · [料金を見る](https://berryon.ai/compare-pricing)

### Docker でローカル実行

[![Docker Self-Host](https://img.shields.io/badge/Self--Host-Docker_Compose-2496ED.svg)](../self-hosting.md)

どちらのキャンバスでも、GPU や API キーなしで作品を編集し、書き出せます。

#### 1. Berryon を起動する

Git、POSIX シェル（`sh`）、Compose v2.20 以降を含む Docker を用意します。Docker を起動し、ターミナルで次のコマンドを実行します。

```sh
git clone https://github.com/Berryon/berryon.git
cd berryon
sh scripts/setup-selfhost.sh
```

スクリプトがローカル環境用の秘密情報を生成して `.env.selfhost` に保存し、アプリを起動します。このファイルは公開しないでください。

#### 2. ログインしてサンプルを開く

[localhost:8080](http://localhost:8080) を開き、メールアドレスを入力してログインコードをリクエストします。次のコマンドでローカルの API ログを表示し、6 桁のコードを確認します。ログは公開しないでください。

```sh
docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost logs --tail 60 api
```

ログインしたら、[4 つのサンプルプロジェクト](http://localhost:8080/examples/)から 1 つ選びます。編集用のコピーが開くので、**Marea** のコーヒーポスターの見出しを変えたり、短編映像 **Orbit** の字幕を編集して書き出したりしてみましょう。

#### 3. AI 生成を有効にする（任意）

必要なキーを `.env.selfhost` に記入し、`sh scripts/setup-selfhost.sh` をもう一度実行します。画像と動画の生成には共通のキーが 1 つあれば十分です。デザインエージェントやテキストノードでの AI による文章作成も使う場合は、言語モデルのキーを追加します。

| 機能 | 使う機能ごとにどちらか 1 つを選択 |
| --- | --- |
| 画像・動画生成 | `FAL_KEY` または `APIMART_API_KEY` |
| デザインエージェントと AI による文章作成 | `OPENAI_API_KEY` または `ANTHROPIC_API_KEY` |

<details>
<summary>fal.ai (<code>FAL_KEY</code>) · 画像 19 モデル、動画 16 モデル</summary>

- **画像** — Nano Banana 2, 2.1, 3, Pro · GPT Image 2, 2.5 Flare, 2.5 Sunburst, 2.6 Flare, 2.6 Sunburst · Seedream 4.5, 5 Lite, 5 Pro, 5.5 · FLUX.2 Pro, FLUX.3 Image, FLUX.3 Image Klein · Kling Image 4.0, Kling Image 4.0 Long Image · Ideogram 4.5
- **動画** — Veo 3.1, 3.1 Fast · Kling 3.0 Pro, 4.5 Preview · Seedance 1.5 Pro, 2.0, 2.0 Fast, 2.5, 2.5 Flash · MiniMax H3 · Grok Imagine Video 1.5 · Happy Horse · MAGI-2 · HappyWan, HappyWan Prime · Meta Muse Video 2

</details>

<details>
<summary>APIMart (<code>APIMART_API_KEY</code>) · 画像 22 モデル、動画 15 モデル</summary>

- **画像** — Nano Banana 2, 2.1, 3, Pro · GPT Image 2, 2.5 Flare, 2.5 Sunburst, 2.6 Flare, 2.6 Sunburst · Seedream 4.5, 5 Lite, 5 Pro, 5.5 · FLUX.2 Pro, FLUX.3 Image, FLUX.3 Image Klein · Kling Image 4.0, Kling Image 4.0 Long Image · Midjourney v7, v8.1, v8.2 · GPT Image 1.5
- **動画** — Veo 3.1, 3.1 Fast · Kling 3.0 Pro, 4.5 Preview · Seedance 1.5 Pro, 2.0, 2.0 Fast, 2.5, 2.5 Flash · MiniMax H3 · Grok Imagine Video 1.5 · Happy Horse · MAGI-2 · HappyWan, HappyWan Prime

</details>

Docker 環境では、プロジェクトは PostgreSQL に、メディアは RustFS に保存されます。AI で生成すると、その処理に必要なプロンプトと参考素材がプロバイダーに送信されます。利用料はプロバイダーに直接支払います。Berryon のプラットフォーム手数料はかかりません。

[セルフホスティングガイド](../self-hosting.md) · [API キーの設定例](../self-hosting.md#provider-keys) · [モデルごとに使える入力形式](../self-hosting.md#media-model-coverage)

## 開発

### リポジトリの構成

| ディレクトリ | 役割 |
| --- | --- |
| `apps/web` | デザインと動画のキャンバスを備えた React アプリ |
| `apps/api` | 認証、プロジェクト管理、生成リクエストを扱う Hono API |
| `apps/worker` | 生成ジョブの処理と生成したメディアの保存 |
| `packages/shared` | 共通スキーマ、モデルの機能と料金の定義 |
| `packages/generation-core` | プロバイダーへのリクエストと料金の精算処理 |

### 開発環境を起動する

Docker（Compose v2.20 以降、OrbStack も可）を起動します。Node.js 24 と pnpm 12.5.1 を使い、リポジトリのルートで次のコマンドを実行します。

```sh
corepack enable
corepack pnpm@12.5.1 install
pnpm dev
```

`pnpm dev` は必要に応じて [API](../../apps/api/.env.example) と [Web](../../apps/web/.env.example) のサンプル環境ファイルをコピーし、未起動なら Docker で PostgreSQL と RustFS オブジェクトストレージを起動してデータベースのマイグレーションを適用し、API、Web アプリ、生成ワーカーをまとめて起動します。サンプル設定ではローカルの Dev User として自動でサインインし、ローカルメディアストレージも設定されるため、画像アップロードとメディア表示がそのまま動作します。ターミナルに表示される Portless の Web URL を開いてください。

## ライセンス

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL--3.0--only-blue.svg)](../../LICENSE)
[![Commercial License](https://img.shields.io/badge/Enterprise-Commercial_License-black.svg)](../../COMMERCIAL-LICENSE.md)

Berryon は [AGPL-3.0-only](../../LICENSE) または [DUMBOTECH LTD](https://berryon.ai/enterprise) の[商用ライセンス](../../COMMERCIAL-LICENSE.md)で利用できます。商用ライセンスのお問い合わせ先は `enterprise@berryon.ai` です。外部からの貢献には [CLA](../../CLA.md) への同意が必要です。

<sub>Berryon は Lovart および TapNow と提携していない独立したプロジェクトです。</sub>
