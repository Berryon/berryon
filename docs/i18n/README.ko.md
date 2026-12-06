<div align="center">

# Berryon

### Lovart + Libtv를 대체하는 오픈소스 셀프호스팅 통합 대안*

**듀얼 캔버스 AI 크리에이티브 워크스페이스: 무한 디자인 Agent 캔버스 + 비주얼 Node Flow 및 스토리보드 파이프라인 — BYOK 및 완전한 데이터 주권 지원**

[English](../../README.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | **한국어** | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md)

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL--3.0--only-blue.svg)](../../LICENSE)
[![Commercial License](https://img.shields.io/badge/Enterprise-Commercial_License-black.svg)](../../COMMERCIAL-LICENSE.md)
[![Docker Self-Host](https://img.shields.io/badge/Self--Host-Docker_Compose-2496ED.svg)](#docker-compose-3분-셀프호스팅-빠른-시작)

[웹사이트](https://berryon.ai) · [투명한 가격 비교](https://berryon.ai/compare-pricing) · [엔터프라이즈](https://berryon.ai/enterprise) · [빠른 시작](#docker-compose-3분-셀프호스팅-빠른-시작)

</div>

---

## 왜 Berryon인가?

대부분의 AI 크리에이티브 팀은 두 개의 단절된 클로즈드 SaaS 도구 사이를 오갑니다. 비주얼 콘셉트를 위한 **AI 디자인 Agent 캔버스**(Lovart 등)와 반복 가능한 영상 제작을 위한 **노드/스토리보드 파이프라인**(Libtv 등)을 따로 구독하면서 매달 높은 좌석 구독료, 만료되는 크레딧, 데이터 종속을 감수해야 했습니다.

**Berryon은 두 패러다임을 하나의 오픈소스 워크스페이스로 통합합니다.** Docker Compose로 3분 만에 자체 서버에 배포하고, 개인 API 키(BYOK)를 연결해 **플랫폼 수수료 0%** 로 운영할 수 있습니다.

| 비교 항목 | 클로즈드 SaaS (Lovart / Libtv) | **Berryon Open Source** |
| :--- | :--- | :--- |
| **무한 디자인 Agent 캔버스** | 분리된 상용 제품 | **기본 포함** (`/canvas/:id` — tldraw + AI 디자인 Agent, Brand Kits, 무드보드, Skill 팩) |
| **Node Flow & 스토리보드** | 별도 유료 구독 | **기본 포함** (`/flows/:id` — 비주얼 DAG + Flow Agent 워크플로 플래너, 스토리보드, 배치 큐, 타임라인) |
| **배포 및 데이터 소유권** | 벤더 클라우드 전용 | **Docker Compose 셀프호스팅** (PostgreSQL + RustFS S3 호환 오브젝트 스토리지) |
| **API 키 및 과금 방식** | 월간 좌석 과금 + 크레딧 소멸 | **BYOK (플랫폼 수수료 $0)** 또는 클라우드 PAYG 종량제 (`1 크레딧 = $0.01 USD`, 무기한) |
| **소스 코드 및 확장성** | 비공개 소스 | **AGPL-3.0-only** + 비공개 상용 포크를 위한 기업용 라이선스 제공 |

---

## 실제 구동 화면 (로컬 Docker 오픈소스 에디션)

> 아래 스크린샷은 모두 로컬에서 실행 중인 **5-컨테이너 오픈소스 Docker Compose 환경**(`http://localhost:8080`)에서 직접 캡처했습니다.

### 1. 무한 디자인 Agent 캔버스 *(Lovart 대안)*

**Skill 팩**, **Brand Kits**, **무드보드**, `@` 캔버스 참조를 활용해 디자인 Agent와 자연어로 협업하세요. Agent가 컷 구성과 프롬프트를 설계하고 이미지/비디오 모델을 호출한 뒤, 결과물을 로컬 **RustFS / S3** 버킷에 저장하고 무한 **tldraw** 캔버스 위에 즉시 배치합니다.

![로컬 Docker에서 실행 중인 무한 디자인 Agent 캔버스](../assets/oss/infinite-design-canvas.png)

### 2. 비주얼 Node Flow & Flow Agent *(Libtv 대안)*

자연어로 멀티 샷 광고 브리프를 입력하면 **Flow Agent**가 실행 가능한 그래프(`Creative Brief -> Keyframe Image Nodes -> Video Shot Nodes -> Voiceover Audio Node`)를 자동 구성하며 **스토리보드**, **일관성 도구**, **배치 큐**, **타임라인**까지 한 번에 제공합니다.

![로컬 Docker에서 실행 중인 Node Flow 및 Flow Agent](../assets/oss/node-flow-agent.png)

### 3. BYOK(사용자 API 키) 및 스토리지 상태 확인

설정 모달의 깔끔한 4개 프로바이더 카드에 **OpenAI 호환**(OpenAI, DeepSeek, OpenRouter, Ollama), **Anthropic 호환**(Claude, MiniMax), **APIMart**, **fal.ai** API 키를 **AES-256-GCM**으로 암호화 저장할 수 있습니다. 사용자별 BYOK 키는 `.env.selfhost` 서버 기본값을 우선 덮어쓰며, **Self-Host Mode** 및 **S3 / RustFS** 상태를 즉시 확인할 수 있습니다.

![로컬 Docker의 BYOK 설정 모달](../assets/oss/selfhost-byok-settings.png)

### 4. 투명한 가격 공개

공급사 원가 리스트와 Berryon 클라우드 종량제(`1 크레딧 = $0.01 USD + 5.5% + $0.40/충전`, 만료 없음)를 한눈에 비교하거나, Docker + BYOK 셀프호스팅으로 **$0.00 플랫폼 수수료**로 이용할 수 있습니다. Nano Banana 2 및 Pro 기준 공개 연간 플랜 대비 **3.6x–8.4x** 저렴합니다.

![로컬 Docker의 투명한 가격 비교 페이지](../assets/oss/transparent-pricing.png)

---

## 아키텍처

Berryon은 **pnpm workspaces**와 **Turborepo** 기반 TypeScript 모노레포이며, 셀프호스팅 Docker 스택은 `:8080` Caddy 프록시 뒤에서 **5개 서비스**로 구성됩니다.

```text
브라우저 (:8080)
   │
   ▼
┌──────────────────────────────┐
│  web (React 19 + Caddy)      │  ── 정적 SPA/SSR + 리버스 프록시 (/api/*, /media/*)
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
   작업, 크레딧, 암호화 BYOK  APIMart / fal.ai 폴링 및 미디어 저장
```

| 패키지 / 앱 | 주요 역할 |
| :--- | :--- |
| `apps/web` | React 19 + React Router v8 UI, tldraw 무한 캔버스, Node Flow 및 스토리보드 UI, BYOK 설정 |
| `apps/api` | Hono REST/SSE API, Drizzle ORM, Better Auth 인증, AES-256-GCM BYOK 저장소, Agent/Flow 플래너 |
| `apps/worker` | 셀프호스팅 생성 작업 큐 워커 및 RustFS / S3 미디어 저장 처리 |
| `packages/shared` | 공통 Zod 스키마, 크레딧/가격 계산 로직, 모델 카탈로그 |
| `packages/generation-core` | APIMart 및 fal.ai 공통 요청/정산 인터페이스 |

---

## Docker Compose 3분 셀프호스팅 빠른 시작

### 사전 준비물

- **Docker Engine** 및 **Docker Compose v2** (`docker compose version`)
- **최소 1-키 구성 (미디어 키 1개 + LLM 키 1개로 바로 시작)**:
  - **미디어 생성 (택1)**: `APIMART_API_KEY` *(권장)* **또는** `FAL_KEY` (둘 다 설정 시 APIMart 우선)
  - **Agent & Flow LLM (택1)**: **OpenAI 호환** (`OPENAI_API_KEY` + `OPENAI_BASE_URL` + `OPENAI_MODEL` — DeepSeek, OpenAI, OpenRouter, Ollama 지원) **또는** **Anthropic 호환** (`ANTHROPIC_API_KEY` + `ANTHROPIC_BASE_URL` + `ANTHROPIC_MODEL` — Claude, MiniMax 지원)

### 1. 저장소 클론 및 환경 변수 설정

```bash
git clone https://github.com/Berryon/berryon.git
cd berryon
cp .env.selfhost.example .env.selfhost
```

`.env.selfhost` 파일을 열어 보안 키와 최소 미디어 + LLM API 키를 입력합니다.

`openssl rand -hex 32`로 임의의 16진수 비밀번호를 생성하세요. 같은 출력값을 `POSTGRES_PASSWORD`와 `DATABASE_URL`의 비밀번호 부분에 넣으세요.

```bash
# 필수 보안 및 스토리지 시크릿
POSTGRES_PASSWORD=change-me-strong-password
DATABASE_URL=postgresql://berryon:change-me-strong-password@postgres:5432/berryon
BETTER_AUTH_SECRET=$(openssl rand -hex 32)
BYOK_ENCRYPTION_KEY=$(openssl rand -hex 32)
S3_ACCESS_KEY_ID=berryon-s3-admin
S3_SECRET_ACCESS_KEY=change-me-strong-s3-secret

# Step 1: 미디어 생성 공급자 키 (택1 — 둘 다 설정 시 APIMart 우선)
APIMART_API_KEY=sk-...
# 또는 fal.ai 사용:
# FAL_KEY=...

# Step 2: Agent & Flow LLM 키 (두 프로토콜 중 택1)
# 옵션 1: OpenAI 호환 (DeepSeek 바로 사용 예시; OpenAI / OpenRouter / Ollama도 지원)
OPENAI_API_KEY=sk-...
OPENAI_BASE_URL=https://api.deepseek.com
OPENAI_MODEL=deepseek-chat
# 옵션 2: Anthropic 호환 (Claude / MiniMax)
# ANTHROPIC_API_KEY=sk-ant-...
# ANTHROPIC_BASE_URL=https://api.anthropic.com
# ANTHROPIC_MODEL=claude-sonnet-4-6
```

> **팁**: `TURNSTILE_SITE_KEY`와 `RESEND_API_KEY`를 비워두면 API 로그에 6자리 이메일 OTP 코드가 출력되므로 외부 도메인이나 메일 서버 없이도 바로 로그인할 수 있습니다.

### 2. 5-컨테이너 스택 실행

```bash
docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost up -d --build
```

DB 마이그레이션 및 헬스 체크(약 20~40초) 완료 후 브라우저에서 접속하세요.

👉 **[http://localhost:8080](http://localhost:8080)**

1. **Sign In**을 누르고 아무 이메일이나 입력한 뒤, `docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost logs api --tail 30`에서 6자리 OTP 코드를 확인해 로그인합니다.
2. 셀프호스팅 계정은 Stripe 페이월 없이 **10,000 로컬 영구 크레딧**을 자동 지급받습니다.
3. **프로필 메뉴 → Settings → API Keys (BYOK)**에서 언제든지 사용자별 암호화 API 키를 등록·교체할 수 있습니다.

---

## 로컬 모노레포 개발

컨테이너 외부에서 개발 및 기여하려면 **Node 24**와 **pnpm 12.5.1**이 필요합니다.

```bash
corepack enable
corepack pnpm@12.5.1 install
pnpm docker:up          # 로컬 PostgreSQL 실행
pnpm dev:api            # Hono API 실행
pnpm dev:web            # React Router 웹 앱 실행
pnpm dev:worker         # 셀프호스팅 워커 실행
```

---

## 지원 AI 공급자

| 분류 | 지원 공급자 | 비고 |
| :--- | :--- | :--- |
| **디자인 Agent & Flow AI (LLM)** | **OpenAI 호환** (`OPENAI_API_KEY`: DeepSeek `https://api.deepseek.com` / `deepseek-chat`, OpenAI `gpt-4o`, OpenRouter, Ollama) **또는** **Anthropic 호환** (`ANTHROPIC_API_KEY`: Claude `claude-sonnet-4-6`, MiniMax `MiniMax-M3`) | 두 프로토콜 중 택1; 사용자 지정 Base URL은 사설/내부 IP 차단 SSRF 검증 적용 |
| **이미지 및 비디오 생성** | **APIMart** **또는** **fal.ai** *(둘 다 설정 시 APIMart 우선)* | T2I, 이미지 편집, 레이어 분해, 업스케일, 배경 제거, I2V, T2V, 오디오 지원 |
| **오브젝트 스토리지** | **RustFS 1.0.7** *(Docker 기본 내장)*, AWS S3, Cloudflare R2 | `S3_ENDPOINT` 및 `S3_PRESIGN_ENDPOINT`를 통해 모든 S3 호환 버킷 연동 |

---

## 라이선스 및 상용 사용 안내

Berryon은 듀얼 라이선스를 채택하고 있습니다.

- **오픈소스 라이선스 ([`LICENSE`](../../LICENSE))**: **`AGPL-3.0-only`** 로 배포됩니다. 자체 인프라에서 자유롭게 실행·학습·수정·셀프호스팅할 수 있으며, 네트워크 서비스로 수정본을 제공할 경우 AGPL-3.0에 따라 소스를 공개해야 합니다.
- **상용 라이선스 ([`COMMERCIAL-LICENSE.md`](../../COMMERCIAL-LICENSE.md))**: AGPL-3.0 의무 없이 독점 수정, OEM 임베딩 또는 비공개 사내 플랫폼 구축이 필요한 조직을 위해 **DUMBOTECH LTD**가 상용 라이선스를 제공합니다. 문의: **`enterprise@berryon.ai`** 또는 [`https://berryon.ai/enterprise`](https://berryon.ai/enterprise)
- **기여자 라이선스 동의 ([`CLA.md`](../../CLA.md))**: 모든 외부 기여는 듀얼 라이선스 지속성을 위해 CLA 서명이 필요합니다.

---

<p align="center">
  <sub>* Lovart 및 Libtv는 각 소유권자의 상표입니다. Berryon은 독립적인 오픈소스 프로젝트이며 해당 기업들과 제휴, 후원 또는 보증 관계가 없습니다.</sub>
</p>
