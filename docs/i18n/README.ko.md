<h1 align="center"><img src="../../apps/web/public/web-app-manifest-192x192.png" width="42" height="42" alt="" /> Berryon</h1>

<div align="center">

**Lovart + TapNow를 대체하는 오픈 소스 제작 도구**

무한 캔버스에서 브랜드 비주얼을 디자인하고 영상 캔버스에서 단편 영화와 숏폼 드라마를 한 컷씩 만드세요.

**[Berryon Cloud 사용해 보기](https://berryon.ai/ko)**　·　**[Docker로 로컬에서 실행하기](#docker로-로컬에서-실행하기)**　·　[5초 영상 재생](https://berryon.ai/home-v2/studio/ball.mp4)

<a href="https://berryon.ai/ko#design"><img src="../assets/oss/mono-silver.webp" width="49%" alt="MONO · 실버 컬렉션" /></a>
<a href="https://berryon.ai/home-v2/studio/ball.mp4"><img src="../assets/oss/summer-swing.webp" width="49%" alt="한여름의 한 방" /></a>

[English](../../README.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | **한국어** | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md)

</div>

## Berryon으로 만들 수 있는 것

### 디자인 캔버스 · 제품 사진 한 장으로 만드는 광고 캠페인

**MONO · 실버 컬렉션**　[디자인 과정 보기 ↗](https://berryon.ai/ko#design)

헤드폰 사진 한 장으로 시작하세요. **디자인 에이전트**에게 조명 세 가지를 요청하고 결과를 나란히 비교하세요. 이어컵의 금속 질감을 다듬은 다음 제품 사진과 착용 사진, 세부 컷을 한 장의 제안서로 구성합니다.

![MONO 헤드폰과 착용 사진, 세부 컷을 배치한 디자인 캔버스](../assets/oss/design-canvas.webp)

### 영상 캔버스(베타) · 스토리보드에서 단편 영화까지

**한여름의 한 방**　▶ [5초 영상 재생](https://berryon.ai/home-v2/studio/ball.mp4) · [첫 영상 만들기](../node-flow/quickstart.md)

타자의 눈빛을 **1.25초** 동안 보여 주고 와이드 샷으로 전환해 **3.75초** 동안 스윙을 담습니다. 텍스트와 키프레임, 영상 노드를 연결하고 스토리보드에서 순서를 확인하세요. 타임라인에서 컷을 다듬고 자막이나 음성을 추가한 뒤 브라우저에서 MP4로 내보낼 수 있습니다.

![한여름의 한 방의 키프레임과 영상 노드, 두 컷으로 구성된 타임라인](../assets/oss/video-canvas.webp)

## 시작하기

### Berryon Cloud 사용하기

가입하면 1달러 크레딧이 제공됩니다. 구독이나 API 키 없이 브라우저에서 바로 시작하고 생성 전에 요금을 확인하세요. 공급자 API 요금에 플랫폼 수수료 20%를 더한 금액이 선불 잔액에서 차감됩니다. [Berryon Cloud 사용해 보기](https://berryon.ai/ko) · [요금 보기](https://berryon.ai/compare-pricing)

### Docker로 로컬에서 실행하기

[![Docker Self-Host](https://img.shields.io/badge/Self--Host-Docker_Compose-2496ED.svg)](../self-hosting.md)

GPU나 API 키 없이도 두 캔버스에서 작업을 편집하고 내보낼 수 있습니다.

#### 1. Berryon 실행하기

Git, POSIX 셸(`sh`), Compose v2.20 이상이 포함된 Docker를 준비하세요. Docker를 시작한 뒤 터미널에서 다음 명령을 실행하세요.

```sh
git clone https://github.com/Berryon/berryon.git
cd berryon
sh scripts/setup-selfhost.sh
```

설치 스크립트가 로컬 환경에 필요한 인증 정보를 생성해 `.env.selfhost`에 저장하고 앱을 실행합니다. 이 파일은 외부에 공개하지 마세요.

#### 2. 로그인하고 예제 열기

[localhost:8080](http://localhost:8080)에서 이메일 주소를 입력하고 로그인 코드를 요청하세요. 다음 명령으로 로컬 API 로그에서 여섯 자리 코드를 확인하세요. 로그는 외부에 공개하지 마세요.

```sh
docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost logs --tail 60 api
```

로그인한 뒤 [예제 프로젝트 4개](http://localhost:8080/examples/) 중 하나를 선택하면 편집할 수 있는 사본이 열립니다. **Marea** 커피 포스터의 제목을 바꾸거나 단편 영화 **Orbit**의 자막을 수정한 뒤 영상을 내보내 보세요.

#### 3. AI 생성 기능 켜기(선택 사항)

`.env.selfhost`에 필요한 키를 입력한 뒤 `sh scripts/setup-selfhost.sh`를 다시 실행하세요. 미디어 API 키 하나로 이미지와 영상을 모두 생성할 수 있습니다. 디자인 에이전트나 텍스트 노드의 AI 글쓰기 기능도 사용하려면 언어 모델 키를 추가하세요.

| 기능 | 사용할 기능마다 키 하나 선택 |
| --- | --- |
| 이미지 및 영상 생성 | `FAL_KEY` 또는 `APIMART_API_KEY` |
| 디자인 에이전트 및 AI 글쓰기 | `OPENAI_API_KEY` 또는 `ANTHROPIC_API_KEY` |

<details>
<summary>fal.ai (<code>FAL_KEY</code>) · 이미지 모델 19개, 동영상 모델 16개</summary>

- **이미지** — Nano Banana 2, 2.1, 3, Pro · GPT Image 2, 2.5 Flare, 2.5 Sunburst, 2.6 Flare, 2.6 Sunburst · Seedream 4.5, 5 Lite, 5 Pro, 5.5 · FLUX.2 Pro, FLUX.3 Image, FLUX.3 Image Klein · Kling Image 4.0, Kling Image 4.0 Long Image · Ideogram 4.5
- **동영상** — Veo 3.1, 3.1 Fast · Kling 3.0 Pro, 4.5 Preview · Seedance 1.5 Pro, 2.0, 2.0 Fast, 2.5, 2.5 Flash · MiniMax H3 · Grok Imagine Video 1.5 · Happy Horse · MAGI-2 · HappyWan, HappyWan Prime · Meta Muse Video 2

</details>

<details>
<summary>APIMart (<code>APIMART_API_KEY</code>) · 이미지 모델 22개, 동영상 모델 15개</summary>

- **이미지** — Nano Banana 2, 2.1, 3, Pro · GPT Image 2, 2.5 Flare, 2.5 Sunburst, 2.6 Flare, 2.6 Sunburst · Seedream 4.5, 5 Lite, 5 Pro, 5.5 · FLUX.2 Pro, FLUX.3 Image, FLUX.3 Image Klein · Kling Image 4.0, Kling Image 4.0 Long Image · Midjourney v7, v8.1, v8.2 · GPT Image 1.5
- **동영상** — Veo 3.1, 3.1 Fast · Kling 3.0 Pro, 4.5 Preview · Seedance 1.5 Pro, 2.0, 2.0 Fast, 2.5, 2.5 Flash · MiniMax H3 · Grok Imagine Video 1.5 · Happy Horse · MAGI-2 · HappyWan, HappyWan Prime

</details>

Docker 환경에서는 프로젝트를 PostgreSQL에, 미디어를 RustFS에 저장합니다. AI 생성 기능을 사용하면 요청에 필요한 프롬프트와 참고 자료가 모델 제공업체에 전송됩니다. 사용료는 제공업체에 직접 지불하며 Berryon 플랫폼 수수료는 없습니다.

[셀프 호스팅 가이드](../self-hosting.md) · [API 키 설정 예시](../self-hosting.md#provider-keys) · [모델별 입력 형식](../self-hosting.md#media-model-coverage)

## 개발

### 저장소 구조

| 디렉터리 | 역할 |
| --- | --- |
| `apps/web` | 디자인 캔버스와 영상 캔버스를 제공하는 React 앱 |
| `apps/api` | 인증, 프로젝트 관리, 생성 요청을 처리하는 Hono API |
| `apps/worker` | 생성 작업 처리 및 결과 미디어 저장 |
| `packages/shared` | 공통 스키마, 모델별 기능 및 요금 정보 |
| `packages/generation-core` | 모델 제공업체에 보내는 요청 및 요금 정산 처리 |

### 개발 환경 실행하기

먼저 Docker(Compose v2.20 이상, OrbStack도 가능)를 시작하세요. Node.js 24와 pnpm 12.5.1을 사용하고 저장소 루트에서 다음 명령을 실행합니다.

```sh
corepack enable
corepack pnpm@12.5.1 install
pnpm dev
```

`pnpm dev`는 필요하면 [API](../../apps/api/.env.example)와 [Web](../../apps/web/.env.example) 예제 환경 파일을 복사하고, 아직 실행 중이 아니면 Docker로 PostgreSQL과 RustFS 객체 스토리지를 시작해 데이터베이스 마이그레이션을 적용하며, API, 웹 앱, 생성 워커를 함께 실행합니다. 예제 설정은 로컬 Dev User로 자동 로그인하고 로컬 미디어 스토리지를 구성하므로 이미지 업로드와 미디어 표시가 별도 설정 없이 동작합니다. 터미널에 표시되는 Portless 웹 URL을 여세요.

## 라이선스

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL--3.0--only-blue.svg)](../../LICENSE)
[![Commercial License](https://img.shields.io/badge/Enterprise-Commercial_License-black.svg)](../../COMMERCIAL-LICENSE.md)

Berryon은 [AGPL-3.0-only](../../LICENSE) 또는 [DUMBOTECH LTD](https://berryon.ai/enterprise)의 [상용 라이선스](../../COMMERCIAL-LICENSE.md)로 사용할 수 있습니다. 상용 라이선스 문의는 `enterprise@berryon.ai`로 보내 주세요. 외부 기여자는 [CLA](../../CLA.md)에 동의해야 합니다.

<sub>Berryon은 Lovart 및 TapNow와 제휴 관계가 없는 독립 프로젝트입니다.</sub>
