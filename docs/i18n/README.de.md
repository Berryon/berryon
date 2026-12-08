<div align="center">

# Berryon

### Open-Source- und Self-Hosting-Alternative zu Lovart + Libtv*

**Dual-Canvas KI-Kreativ-Workspace: Unendlicher Design-Agent-Canvas + Visuelle Node-Flow- & Storyboard-Pipeline, mit BYOK und voller Datensouveränität**

[English](../../README.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | [한국어](README.ko.md) | [Español](README.es.md) | [Français](README.fr.md) | **Deutsch**

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL--3.0--only-blue.svg)](../../LICENSE)
[![Commercial License](https://img.shields.io/badge/Enterprise-Commercial_License-black.svg)](../../COMMERCIAL-LICENSE.md)
[![Docker Self-Host](https://img.shields.io/badge/Self--Host-Docker_Compose-2496ED.svg)](#schnellstart-self-hosting-mit-docker-compose-in-3-minuten)

[Website](https://berryon.ai) · [Transparente Preise](https://berryon.ai/compare-pricing) · [Enterprise](https://berryon.ai/enterprise) · [Schnellstart](#schnellstart-self-hosting-mit-docker-compose-in-3-minuten)

</div>

---

## Warum Berryon?

KI-Kreativteams zahlen oft für zwei getrennte Closed-Source-SaaS-Plattformen: einen **KI-Design-Agent-Canvas** (wie Lovart) für visuelle Konzepte und eine **Node-/Storyboard-Pipeline** (wie Libtv) für reproduzierbare Multi-Shot-Videoproduktion. Beide berechnen monatliche Platzgebühren, und die Daten bleiben beim Anbieter.

**Berryon bringt beide Werkzeuge in einem Open-Source-Workspace zusammen.** Sie betreiben ihn per Docker Compose in 3 Minuten auf Ihrer eigenen Infrastruktur, mit Ihren eigenen API-Keys (BYOK) und **0 % Plattformaufschlag**.

| Funktion | Geschlossene SaaS-Tools (Lovart / Libtv) | **Berryon Open Source** |
| :--- | :--- | :--- |
| **Unendlicher Design-Agent-Canvas** | Getrenntes proprietäres Produkt | **Enthalten** (`/canvas/:id`: tldraw + KI-Design-Agent, Brand Kits, Moodboards, Skill Packs) |
| **Node Flow & Storyboard-Pipeline** | Separates Abonnement | **Enthalten** (`/flows/:id`: Visueller DAG + Flow-Agent-Planer, Storyboard, Batch-Warteschlange, Timeline) |
| **Deployment & Datensouveränität** | Nur Anbieter-Cloud | **Self-Hosting via Docker Compose** (PostgreSQL + RustFS S3-kompatibler Objektspeicher) |
| **API-Keys & Abrechnung** | Feste Abo-Gebühren + verfallende Credits | **BYOK (0 $ Plattformgebühr)** oder Cloud mit vorausbezahltem USD-Guthaben (Herstellerlistenpreis, ohne Verfall) |
| **Quellcode & Erweiterbarkeit** | Geschlossener Quellcode | **AGPL-3.0-only** + kommerzielle Lizenzen für proprietäre Forks |

---

## Live-Einblicke (Selbstgehostete Docker-Edition)

> Alle folgenden Screenshots stammen aus einem lokal laufenden **Open-Source Docker Compose Stack mit 5 Containern** (`http://localhost:8080`).

### 1. Unendlicher Design-Agent-Canvas *(Lovart-Alternative)*

Chatten Sie mit dem Design Agent und nutzen Sie dabei **Skill Packs**, **Brand Kits**, **Moodboards** und `@`-Canvas-Referenzen. Der Agent plant Motive, ruft Bild-/Videomodelle auf, speichert Assets im lokalen **RustFS / S3**-Bucket und platziert die Ebenen auf dem unendlichen **tldraw**-Canvas.

![Unendlicher Design-Agent-Canvas im lokalen Docker-Betrieb](../assets/oss/infinite-design-canvas.png)

### 2. Visueller Node Flow & Flow Agent *(Libtv-Alternative)*

Beschreiben Sie ein Werbebriefing mit mehreren Shots in natürlicher Sprache, und **Flow Agent** erstellt einen ausführbaren Graphen (`Creative Brief -> Keyframe-Bild-Nodes -> Video-Shot-Nodes -> Voiceover-Audio-Node`) mit **Storyboard**, **Konsistenz-Tools**, **Batch-Queue** und **Timeline**.

![Visueller Node Flow und Flow Agent im lokalen Docker-Betrieb](../assets/oss/node-flow-agent.png)

### 3. BYOK (Bring Your Own Key) & Speicherstatus

Die Einstellungen bieten 4 Karten für persönliche Keys: **OpenAI-Kompatibel** (OpenAI, DeepSeek, OpenRouter, Ollama), **Anthropic-Kompatibel** (Claude, MiniMax), **APIMart** und **fal.ai**. Berryon verschlüsselt sie im Ruhezustand mit **AES-256-GCM**. Nutzer-BYOK-Keys überschreiben `.env.selfhost`-Serverdefaults, und Status-Badges zeigen **Self-Host Mode** und **S3 / RustFS** an.

![Self-Host BYOK-Einstellungen im lokalen Docker-Betrieb](../assets/oss/selfhost-byok-settings.png)

### 4. Volle Preistransparenz

Vergleichen Sie Hersteller-Listenpreise direkt mit Berryon Cloud (Herstellerlistenpreis, `5,5 % + 0,40 $` pro Aufladung, Guthaben ohne Verfall). Bei Nano Banana 2 & Pro liegen die Cloud-Kosten (mit 5,5 % Aufladegebühr, ohne die 0,40 $ je Aufladung) **4,8x–10,1x** unter den veröffentlichten Preisen von Lovart und Renoise. Alternativ betreiben Sie Berryon per Docker + BYOK mit **0,00 $ Plattformgebühr**.

![Transparente Preise im lokalen Docker-Betrieb](../assets/oss/transparent-pricing.png)

---

## Architektur

Berryon ist als TypeScript-Monorepo mit **pnpm workspaces** und **Turborepo** aufgebaut. Der selbstgehostete Docker-Stack betreibt **5 Dienste** hinter Caddy auf Port `:8080`:

```text
Browser (:8080)
   │
   ▼
┌──────────────────────────────┐
│  web (React 19 + Caddy)      │  ── Statisches SPA/SSR + Reverse Proxy (/api/*, /media/*)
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
   Jobs, Guthaben, BYOK     APIMart / fal.ai Polling & Medienablage
```

| Paket / App | Aufgabe |
| :--- | :--- |
| `apps/web` | React 19 + React Router v8 UI, tldraw Unendlicher Canvas, Node Flow & Storyboard UI, BYOK-Einstellungen |
| `apps/api` | Hono REST/SSE API, Drizzle ORM, Better Auth, AES-256-GCM BYOK-Speicher, Agent- & Flow-Planer |
| `apps/worker` | Lokaler Generierungs-Job-Worker und direkte Speicherung in RustFS / S3 |
| `packages/shared` | Gemeinsame Zod-Schemas, Guthaben- & Preisberechnung, Modellkataloge |
| `packages/generation-core` | Einheitliche Auftrags- und Abrechnungsverträge für APIMart und fal.ai |

---

## Schnellstart: Self-Hosting mit Docker Compose (3 Minuten)

### Voraussetzungen

- **Docker Engine** + **Docker Compose v2** (`docker compose version`)
- **Minimale 1-Key-Einrichtung (1 Medien-Key + 1 LLM-Key genügt)**:
  - **Medien (einen wählen)**: `APIMART_API_KEY` *(empfohlen)* **ODER** `FAL_KEY` (wenn beide gesetzt sind, priorisiert Berryon APIMart)
  - **Agent & Flow LLM (einen wählen)**: **OpenAI-Kompatibel** (`OPENAI_API_KEY` + `OPENAI_BASE_URL` + `OPENAI_MODEL`, z. B. DeepSeek, OpenAI, OpenRouter, Ollama) **ODER** **Anthropic-Kompatibel** (`ANTHROPIC_API_KEY` + `ANTHROPIC_BASE_URL` + `ANTHROPIC_MODEL`, z. B. Claude, MiniMax)

### 1. Klonen & Umgebung konfigurieren

```bash
git clone https://github.com/Berryon/berryon.git
cd berryon
cp .env.selfhost.example .env.selfhost
```

Öffnen Sie `.env.selfhost` und setzen Sie die erforderlichen Secrets sowie Ihre minimale Medien- + LLM-Konfiguration:

Erzeugen Sie mit `openssl rand -hex 32` ein zufälliges Hex-Passwort. Verwenden Sie dieselbe Ausgabe für `POSTGRES_PASSWORD` und als Passwort in `DATABASE_URL`.

```bash
# Erforderliche Sicherheits- und Speicher-Secrets
POSTGRES_PASSWORD=change-me-strong-password
DATABASE_URL=postgresql://berryon:change-me-strong-password@postgres:5432/berryon
BETTER_AUTH_SECRET=$(openssl rand -hex 32)
BYOK_ENCRYPTION_KEY=$(openssl rand -hex 32)
S3_ACCESS_KEY_ID=berryon-s3-admin
S3_SECRET_ACCESS_KEY=change-me-strong-s3-secret

# Schritt 1: Medien-Provider (EINEN WÄHLEN; bei beiden hat APIMart Vorrang)
APIMART_API_KEY=sk-...
# Oder fal.ai verwenden:
# FAL_KEY=...

# Schritt 2: Agent & Flow LLM (EIN Protokoll wählen)
# Option 1: OpenAI-Kompatibel (fertiges DeepSeek-Beispiel; funktioniert auch mit OpenAI / OpenRouter / Ollama)
OPENAI_API_KEY=sk-...
OPENAI_BASE_URL=https://api.deepseek.com
OPENAI_MODEL=deepseek-chat
# Option 2: Anthropic-Kompatibel (Claude / MiniMax)
# ANTHROPIC_API_KEY=sk-ant-...
# ANTHROPIC_BASE_URL=https://api.anthropic.com
# ANTHROPIC_MODEL=claude-sonnet-4-6
```

> **Tipp:** Wenn `TURNSTILE_SITE_KEY` und `RESEND_API_KEY` leer bleiben, protokolliert die Self-Host-API den 6-stelligen OTP-Anmeldecode in den `api`-Container-Logs. Sie melden sich ohne eigene Domain oder E-Mail-Server an.

### 2. 5-Container-Stack starten

```bash
docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost up -d --build
```

Nach ~20–40 Sekunden für Datenbankmigrationen und Healthchecks öffnen Sie:

👉 **[http://localhost:8080](http://localhost:8080)**

1. Klicken Sie auf **Sign In**, geben Sie eine beliebige E-Mail-Adresse ein und lesen Sie den 6-stelligen OTP-Code aus `docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost logs api --tail 30`.
2. Self-Host hat kein Guthaben und keine Paywall. Sie nutzen eigene Provider-Keys und die Anbieter rechnen direkt mit Ihnen ab.
3. Öffnen Sie **Profilmenü → Settings → API Keys (BYOK)**, um benutzerspezifische AES-256-GCM-verschlüsselte Keys zu hinterlegen.

---

## Lokale Monorepo-Entwicklung

Für Entwicklung und Beiträge außerhalb von Containern (**Node 24** und **pnpm 12.5.1** erforderlich):

```bash
corepack enable
corepack pnpm@12.5.1 install
pnpm docker:up          # Lokales PostgreSQL starten
pnpm dev:api            # Hono API starten
pnpm dev:web            # React Router Web-App starten
pnpm dev:worker         # Lokalen Generierungs-Worker starten
```

---

## Unterstützte Anbieter

| Kategorie | Anbieter | Hinweise |
| :--- | :--- | :--- |
| **Design Agent & Flow AI (LLM)** | **OpenAI-Kompatibel** (`OPENAI_API_KEY`: DeepSeek `https://api.deepseek.com` / `deepseek-chat`, OpenAI `gpt-4o`, OpenRouter, Ollama) **oder** **Anthropic-Kompatibel** (`ANTHROPIC_API_KEY`: Claude `claude-sonnet-4-6`, MiniMax `MiniMax-M3`) | Eines der beiden Protokolle wählen; benutzerdefinierte Base-URLs werden per SSRF-Prüfung gegen private/interne IPs abgesichert |
| **Bild- & Videogenerierung** | **APIMart** **oder** **fal.ai** *(APIMart wird priorisiert, wenn beide gesetzt sind)* | Text-zu-Bild, Bildbearbeitung, Ebenenzerlegung, Upscaling, Freistellung, Bild-/Text-zu-Video, Audio |
| **Objektspeicher** | **RustFS 1.0.7** *(Standard in Docker)*, AWS S3, Cloudflare R2 | Jeder S3-kompatible Bucket über `S3_ENDPOINT` & `S3_PRESIGN_ENDPOINT` |

---

## Lizenzierung & Kommerzielle Nutzung

Berryon wird dual lizenziert:

- **Open-Source-Lizenz ([`LICENSE`](../../LICENSE))**: Veröffentlicht unter **`AGPL-3.0-only`**. Sie können Berryon frei auf eigener Infrastruktur ausführen, untersuchen, anpassen und selbst hosten; netzwerkweit bereitgestellte Änderungen unterliegen AGPL-3.0.
- **Kommerzielle Lizenz ([`COMMERCIAL-LICENSE.md`](../../COMMERCIAL-LICENSE.md))**: Über **DUMBOTECH LTD** für Unternehmen, die proprietäre Weiterentwicklungen, OEM-Einbettungen oder geschlossene interne Plattformen ohne AGPL-3.0-Copyleft benötigen. Kontakt: **`enterprise@berryon.ai`** oder [`https://berryon.ai/enterprise`](https://berryon.ai/enterprise).
- **Beitragenden-Vereinbarung ([`CLA.md`](../../CLA.md))**: Externe Pull Requests erfordern die Zustimmung zum CLA zur langfristigen Sicherung der Dual-Lizenzierung.

---

<p align="center">
  <sub>* Lovart und Libtv sind Marken ihrer jeweiligen Eigentümer. Berryon ist ein unabhängiges Open-Source-Projekt und steht in keiner geschäftlichen Verbindung zu oder Billigung durch diese Unternehmen.</sub>
</p>
