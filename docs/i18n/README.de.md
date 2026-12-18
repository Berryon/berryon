<div align="center">

<img src="../../apps/web/public/web-app-manifest-192x192.png" width="72" height="72" alt="" />

# Berryon

**Grafikdesign und Videoproduktion mit KI in einer App**

Berryon ist eine Open-Source-Alternative zu Lovart + TapNow. Gestalte ein Plakat auf einer unendlichen Leinwand oder verbinde KI-Modelle miteinander und erstelle Szene für Szene einen Kurzfilm.

[Berryon Cloud ausprobieren](https://berryon.ai) · [Lokal mit Docker starten](#lokal-mit-docker-starten)

[English](../../README.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | [한국어](README.ko.md) | [Español](README.es.md) | [Français](README.fr.md) | **Deutsch**

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL--3.0--only-blue.svg)](../../LICENSE)
[![Commercial License](https://img.shields.io/badge/Enterprise-Commercial_License-black.svg)](../../COMMERCIAL-LICENSE.md)
[![Docker Self-Host](https://img.shields.io/badge/Self--Host-Docker_Compose-2496ED.svg)](../self-hosting.md)

</div>

## Was du mit Berryon gestalten kannst

### Design-Leinwand

Kombiniere Fotos, Schrift und Markenelemente auf einer unendlichen Leinwand zu einem Produktplakat. Gib dem Design-Agenten ein Referenzbild oder ein Moodboard und vergleiche die Entwürfe nebeneinander.

![Produktentwürfe und Referenzbilder auf der Design-Leinwand](../assets/oss/infinite-design-canvas.png)

### Video-Leinwand (Beta)

Verbinde einen Textknoten mit einem Bildknoten, um aus deinem Prompt ein Startbild zu erzeugen. Mit diesem Bild erstellst du im Videoknoten eine Szene. Ordne die Szenen im Storyboard an, füge auf der Zeitleiste Untertitel und einen gesprochenen Kommentar hinzu und exportiere den Film im Browser. [Dein erstes Video erstellen](../node-flow/quickstart.md)

![Verbundene Knoten und die Zeitleiste des Films auf der Video-Leinwand](../assets/oss/node-flow-beta.png)

## Erste Schritte

### Berryon Cloud nutzen

[Melde dich bei Berryon Cloud an](https://berryon.ai) und leg ohne Installation oder eigene API-Schlüssel los. Pro Generierung zahlst du aus deinem Guthaben den Anbieterpreis zuzüglich 20 % Plattformgebühr. [Preise ansehen](https://berryon.ai/compare-pricing)

### Lokal mit Docker starten

Auf beiden Leinwänden kannst du ohne GPU und ohne API-Schlüssel arbeiten und deine Projekte exportieren.

#### 1. Berryon starten

Installiere Git, eine POSIX-Shell (`sh`) und Docker mit Compose ab Version 2.20. Starte Docker und führe diese Befehle im Terminal aus.

```sh
git clone https://github.com/Berryon/berryon.git
cd berryon
sh scripts/setup-selfhost.sh
```

Das Skript erzeugt lokale Zugangsdaten, speichert sie in `.env.selfhost` und startet die App. Halte diese Datei vertraulich.

#### 2. Anmelden und ein Beispiel öffnen

Öffne [localhost:8080](http://localhost:8080) und fordere mit deiner E-Mail-Adresse einen Anmeldecode an. Den sechsstelligen Code findest du in den lokalen API-Protokollen. Halte diese Protokolle vertraulich.

```sh
docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost logs --tail 60 api
```

Wähle nach der Anmeldung eines der [vier Beispielprojekte](http://localhost:8080/examples/). Du erhältst eine bearbeitbare Kopie. Ändere die Überschrift auf dem Kaffeeplakat **Marea** oder bearbeite einen Untertitel in **Orbit** und exportiere den Kurzfilm.

#### 3. KI-Funktionen einrichten (optional)

Trage die gewünschten API-Schlüssel in `.env.selfhost` ein und führe `sh scripts/setup-selfhost.sh` erneut aus. Für Bilder und Videos genügt ein gemeinsamer Schlüssel. Wenn du auch den Design-Agenten nutzen oder in Textknoten mit KI schreiben möchtest, ergänze einen Schlüssel für ein Sprachmodell.

| Funktion | Jeweils einen Schlüssel auswählen |
| --- | --- |
| Bilder und Videos generieren | `FAL_KEY` oder `APIMART_API_KEY` |
| Design-Agent und KI-Texterstellung | `OPENAI_API_KEY` oder `ANTHROPIC_API_KEY` |

<details>
<summary>fal.ai (<code>FAL_KEY</code>) · 19 Bildmodelle, 15 Videomodelle</summary>

- **Bilder** — Nano Banana 2, 2.1, 3, Pro · GPT Image 2, 2.5 Flare, 2.5 Sunburst, 2.6 Flare, 2.6 Sunburst · Seedream 4.5, 5 Lite, 5 Pro, 5.5 · FLUX.2 Pro, FLUX.3 Image, FLUX.3 Image Klein · Kling Image 4.0, Kling Image 4.0 Long Image · Ideogram 4.5
- **Videos** — Veo 3.1, 3.1 Fast · Kling 3.0 Pro, 4.5 Preview · Seedance 1.5 Pro, 2.0, 2.0 Fast, 2.5, 2.5 Flash · MiniMax H3 · Grok Imagine Video 1.5 · Happy Horse · MAGI-2 · HappyWan, HappyWan Prime

</details>

<details>
<summary>APIMart (<code>APIMART_API_KEY</code>) · 22 Bildmodelle, 15 Videomodelle</summary>

- **Bilder** — Nano Banana 2, 2.1, 3, Pro · GPT Image 2, 2.5 Flare, 2.5 Sunburst, 2.6 Flare, 2.6 Sunburst · Seedream 4.5, 5 Lite, 5 Pro, 5.5 · FLUX.2 Pro, FLUX.3 Image, FLUX.3 Image Klein · Kling Image 4.0, Kling Image 4.0 Long Image · Midjourney v7, v8.1, v8.2 · GPT Image 1.5
- **Videos** — Veo 3.1, 3.1 Fast · Kling 3.0 Pro, 4.5 Preview · Seedance 1.5 Pro, 2.0, 2.0 Fast, 2.5, 2.5 Flash · MiniMax H3 · Grok Imagine Video 1.5 · Happy Horse · MAGI-2 · HappyWan, HappyWan Prime

</details>

Bei der lokalen Installation speichert Berryon Projekte in PostgreSQL und Medien in RustFS. Bei jeder Generierung erhält der Anbieter die dafür erforderlichen Prompts und Referenzmedien. Du zahlst direkt an den Anbieter. Berryon erhebt keine Plattformgebühr.

[Anleitung zum Selbsthosting](../self-hosting.md) · [Beispiele zur Konfiguration der API-Schlüssel](../self-hosting.md#provider-keys) · [Unterstützte Eingaben je Modell](../self-hosting.md#media-model-coverage)

## Entwicklung

### Aufbau des Repositorys

| Verzeichnis | Aufgabe |
| --- | --- |
| `apps/web` | React-App mit der Design- und der Video-Leinwand |
| `apps/api` | Hono-API für die Anmeldung, die Projektverwaltung und Generierungsanfragen |
| `apps/worker` | Verarbeitet Aufträge und speichert die erzeugten Medien |
| `packages/shared` | Gemeinsame Datenschemata, Modellfunktionen und Preisberechnung |
| `packages/generation-core` | Anfragen an Modellanbieter und Abrechnung |

### Entwicklungsumgebung starten

Verwende Node.js 24 und pnpm 12.5.1. Richte die Umgebungsdateien anhand der Beispiele für [API](../../apps/api/.env.example) und [Web](../../apps/web/.env.example) ein. Führe anschließend diese Befehle im Stammverzeichnis des Repositorys aus.

```sh
corepack enable
corepack pnpm@12.5.1 install
docker compose -f docker-compose.yml up -d --wait db
pnpm db:migrate
```

Starte `pnpm dev:api`, `pnpm dev:web` und `pnpm dev:worker` jeweils in einem eigenen Terminal.

## Lizenz

Berryon ist unter der [AGPL-3.0-only](../../LICENSE) oder mit einer [kommerziellen Lizenz](../../COMMERCIAL-LICENSE.md) von [DUMBOTECH LTD](https://berryon.ai/enterprise) erhältlich. Bei Fragen zur kommerziellen Lizenz wende dich an `enterprise@berryon.ai`. Externe Mitwirkende müssen dem [CLA](../../CLA.md) zustimmen.

<sub>Berryon ist ein unabhängiges Projekt und steht in keiner Verbindung zu Lovart oder TapNow.</sub>
