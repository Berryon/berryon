<div align="center">

# Berryon

### Lovart + TapNow를 대체할 수 있는 오픈 소스 제작 도구

무한 캔버스에서 디자인하고 텍스트, 이미지, 동영상, 오디오 노드를 연결해 한 컷씩 짧은 영상을 만들어 보세요.

[English](../../README.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | **한국어** | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md)

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL--3.0--only-blue.svg)](../../LICENSE)
[![Commercial License](https://img.shields.io/badge/Enterprise-Commercial_License-black.svg)](../../COMMERCIAL-LICENSE.md)
[![Docker Self-Host](https://img.shields.io/badge/Self--Host-Docker_Compose-2496ED.svg)](../self-hosting.md)

[Berryon Cloud 사용해 보기](https://berryon.ai) · [Docker로 셀프 호스팅](../self-hosting.md) · [첫 영상 만들기](../node-flow/quickstart.md) · [투명한 가격 비교](https://berryon.ai/compare-pricing)

</div>

## 영상 캔버스 (Beta)

로그인한 사용자는 누구나 **New → Video** 에서 영상 캔버스를 열 수 있습니다. 텍스트 노드를 이미지 노드에 연결해 키프레임을 구상하고, 이미지를 동영상 노드에 연결하세요. 스토리보드에서 컷을 확인하고 타임라인에서 내레이션과 자막을 조정한 다음 브라우저에서 영상을 내보낼 수 있습니다.

노드를 편집하고 연결하는 데는 모델 API 키가 필요 없습니다. 베타에서는 사용자가 직접 워크플로를 구성합니다. **Flow Agent는 비활성화되어 있습니다.** 공식 템플릿 게시 및 관리는 관리자만 할 수 있습니다.

![Berryon 영상 작업 공간의 노드 연결과 영상 편집 패널](../assets/oss/node-flow-beta.png)

## Docker로 로컬에서 실행하기

Git, POSIX 셸(`sh`), Compose v2.20 이상이 포함된 Docker가 필요합니다. Docker를 시작한 후 터미널에서 다음 명령을 실행하세요.

```sh
git clone https://github.com/Berryon/berryon.git
cd berryon
sh scripts/setup-selfhost.sh
```

스크립트가 무작위로 생성한 비밀 키를 `.env.selfhost` 에 저장하고 서비스를 시작합니다. 기존 설정은 덮어쓰지 않습니다. 이 파일은 비공개로 보관하고 데이터와 함께 백업하세요. 첫 빌드에서는 이미지와 의존 패키지를 내려받느라 시간이 걸릴 수 있습니다.

[localhost:8080](http://localhost:8080)에서 이메일 주소를 입력하고 로그인 코드를 요청하세요. 기본 로컬 설정에서는 API 로그에서 6자리 코드를 확인합니다. 로그를 공개하지 마세요.

```sh
docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost logs --tail 60 api
```

로그인한 뒤 [로컬 예제](http://localhost:8080/examples/)에서 예제 프로젝트 4개 중 하나를 선택하세요. 작업 공간에 원본의 편집 가능한 사본이 만들어집니다. API 키는 필요하지 않습니다.

빈 캔버스에서 시작하려면 **New → Video** 에서 텍스트 노드를 추가하고 한 문장을 입력하세요. **Saved** 가 표시되면 **Video → My videos** 에서 프로젝트를 다시 열어 내용을 확인하세요.

### API 키가 몇 개 필요한가요?

로컬 편집과 내보내기에는 키가 필요 없습니다. AI를 사용하려면 `.env.selfhost`를 수정하고 `sh scripts/setup-selfhost.sh`를 다시 실행하세요. 생성 비용은 공급자가 청구합니다.

- **이미지와 동영상** — `FAL_KEY` 또는 `APIMART_API_KEY` 하나로 둘 다 생성할 수 있습니다. 공급자별 [입력 형식과 제한 사항](../self-hosting.md#media-model-coverage)을 확인하세요.
- **디자인 Agent와 텍스트 노드의 AI 작성** — `OPENAI_API_KEY` 또는 `ANTHROPIC_API_KEY`를 추가하세요. 새 설정에는 공식 URL과 기본 모델이 들어 있습니다. 호환 서비스를 쓸 때는 키, URL, 모델명을 함께 설정하세요.

<details>
<summary>fal.ai (<code>FAL_KEY</code>) · 이미지 모델 19개, 동영상 모델 15개</summary>

- **이미지** — Nano Banana 2, 2.1, 3, Pro · GPT Image 2, 2.5 Flare, 2.5 Sunburst, 2.6 Flare, 2.6 Sunburst · Seedream 4.5, 5 Lite, 5 Pro, 5.5 · FLUX.2 Pro, FLUX.3 Image, FLUX.3 Image Klein · Kling Image 4.0, Kling Image 4.0 Long Image · Ideogram 4.5
- **동영상** — Veo 3.1, 3.1 Fast · Kling 3.0 Pro, 4.5 Preview · Seedance 1.5 Pro, 2.0, 2.0 Fast, 2.5, 2.5 Flash · MiniMax H3 · Grok Imagine Video 1.5 · Happy Horse · MAGI-2 · HappyWan, HappyWan Prime

</details>

<details>
<summary>APIMart (<code>APIMART_API_KEY</code>) · 이미지 모델 22개, 동영상 모델 15개</summary>

- **이미지** — Nano Banana 2, 2.1, 3, Pro · GPT Image 2, 2.5 Flare, 2.5 Sunburst, 2.6 Flare, 2.6 Sunburst · Seedream 4.5, 5 Lite, 5 Pro, 5.5 · FLUX.2 Pro, FLUX.3 Image, FLUX.3 Image Klein · Kling Image 4.0, Kling Image 4.0 Long Image · Midjourney v7, v8.1, v8.2 · GPT Image 1.5
- **동영상** — Veo 3.1, 3.1 Fast · Kling 3.0 Pro, 4.5 Preview · Seedance 1.5 Pro, 2.0, 2.0 Fast, 2.5, 2.5 Flash · MiniMax H3 · Grok Imagine Video 1.5 · Happy Horse · MAGI-2 · HappyWan, HappyWan Prime

GPT Image 1.5와 Seedance 1.5 Pro는 이전 API를 사용합니다. 계정에서 사용할 수 있는지 먼저 확인하세요.

</details>

[네 가지 조합과 설정 예시 및 업그레이드 안내](../self-hosting.md#provider-keys)

<details>
<summary>실행 전에 설정하는 방법</summary>

전체 설치 명령 대신 저장소 루트에서 아래 명령을 차례대로 실행하세요. 첫 명령을 실행한 후 필요에 따라 `.env.selfhost` 를 편집하세요. 첫 명령이 키를 자동으로 생성합니다. 직접 설정할 때는 각 키마다 터미널에서 `openssl rand -hex 32` 를 실행해 결과만 파일에 붙여 넣으세요. `POSTGRES_PASSWORD` 와 `DATABASE_URL` 안의 비밀번호는 같아야 합니다.

```sh
sh scripts/setup-selfhost.sh --init-only
```

```sh
sh scripts/setup-selfhost.sh
```

</details>

## 디자인 캔버스

무한 캔버스에서 참고 이미지, 브랜드 자료와 레이아웃을 정리하세요. 모델을 설정하면 디자인 에이전트에게 브랜드 키트, 무드보드, 캔버스의 참고 이미지를 활용해 여러 시안을 만들어 달라고 요청할 수 있습니다.

![Berryon 디자인 캔버스](../assets/oss/infinite-design-canvas.png)

## 모델, 비용 및 데이터 흐름

**셀프 호스팅(BYOK)**　**Settings → API Keys (BYOK)** 에 본인 키를 등록하세요. 모델 요금은 공급자에게 직접 지불합니다. Berryon은 플랫폼 수수료를 받지 않으며 인프라 비용은 사용자가 부담합니다.

**Berryon Cloud**　공급자 요금에 플랫폼 수수료 **20%** 를 더한 금액이 선불 잔액에서 차감됩니다. 일괄 실행 전에 예상 비용을 확인하세요. 대기열을 중지해도 이미 제출한 작업에는 요금이 부과될 수 있습니다.

**데이터 흐름**　기본 Docker 구성은 프로젝트를 PostgreSQL에, 미디어를 RustFS에 저장합니다. 외부 모델을 호출하면 해당 요청에 필요한 프롬프트와 참고 자료가 공급자에게 전송됩니다.

**내보내기**　MP4는 데스크톱 Chrome 또는 Edge를 권장합니다. 브라우저에서 필요한 H.264 또는 AAC 기능을 지원하지 않으면 WebM으로 내보낼 수 있습니다.

![셀프 호스팅 공급자 설정](../assets/oss/selfhost-byok-settings.png)

## 아키텍처

Docker에서 다섯 가지 서비스를 실행합니다. Caddy가 웹 앱을 제공하고 API 및 미디어 요청을 전달합니다. API와 워커는 PostgreSQL과 S3 호환 스토리지를 공유합니다.

| 패키지 / 앱 | 주요 역할 |
| :--- | :--- |
| `apps/web` | React 19 + React Router v8 UI, tldraw 무한 캔버스, Node Flow 및 스토리보드 UI, BYOK 설정 |
| `apps/api` | Hono REST/SSE API, Drizzle ORM, Better Auth, AES-256-GCM (BYOK) |
| `apps/worker` | 셀프호스팅 생성 작업 큐 워커 및 RustFS / S3 미디어 저장 처리 |
| `packages/shared` | 공통 Zod 스키마, 잔액/가격 계산 로직, 모델 카탈로그 |
| `packages/generation-core` | APIMart 및 fal.ai 공통 요청/정산 인터페이스 |

## 로컬 모노레포 개발

Node.js 24 · pnpm 12.5.1

로컬 개발 시 [API](../../apps/api/.env.example)와 [Web](../../apps/web/.env.example) 예시를 참고해 환경 파일을 설정한 후 세 개발 프로세스를 각각 별도의 터미널에서 실행하세요.

```bash
corepack enable
corepack pnpm@12.5.1 install
pnpm docker:up          # 로컬 PostgreSQL 실행
pnpm db:migrate
pnpm dev:api            # Hono API 실행
pnpm dev:web            # React Router 웹 앱 실행
pnpm dev:worker         # 셀프호스팅 워커 실행
```

## 라이선스 및 상용 사용 안내

Berryon은 [AGPL-3.0-only](../../LICENSE) 또는 [DUMBOTECH LTD](https://berryon.ai/enterprise)의 [상용 라이선스](../../COMMERCIAL-LICENSE.md)로 사용할 수 있습니다. 상용 라이선스 문의는 `enterprise@berryon.ai`로 보내 주세요. 외부 기여자는 [CLA](../../CLA.md)에 동의해야 합니다.

<sub>Berryon은 Lovart 및 TapNow와 제휴 관계가 없는 독립 프로젝트입니다.</sub>
