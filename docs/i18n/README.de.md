<h1 align="center"><img src="../../apps/web/public/web-app-manifest-192x192.png" width="42" height="42" alt="" /> Berryon</h1>

<div align="center">

**Eine Open-Source-Alternative zu Lovart + TapNow**

Gestalte Markenauftritte auf einer unendlichen Leinwand. Produziere Kurzfilme und Serien auf der Video-Leinwand, Einstellung für Einstellung.

**[Berryon Cloud ausprobieren](https://berryon.ai/)**　·　**[Lokal mit Docker starten](#lokal-mit-docker-starten)**　·　[5-Sekunden-Film ansehen](https://berryon.ai/home-v2/studio/ball.mp4)

<a href="https://berryon.ai/#design"><img src="../assets/oss/mono-silver.webp" width="49%" alt="MONO · Silver Collection" /></a>
<a href="https://berryon.ai/home-v2/studio/ball.mp4"><img src="../assets/oss/summer-swing.webp" width="49%" alt="Summer Swing" /></a>

[English](../../README.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | [한국어](README.ko.md) | [Español](README.es.md) | [Français](README.fr.md) | **Deutsch**

</div>

## Was du mit Berryon gestalten kannst

### Design-Leinwand · Vom Produktfoto zur Kampagne

**MONO · Silver Collection**　[Zur Kampagne ↗](https://berryon.ai/#design)

Lege ein Foto des Kopfhörers auf die Leinwand. Lass den **Design-Agenten** drei Lichtvarianten erstellen und vergleiche sie nebeneinander. Arbeite den Glanz der Ohrmuschel heraus und stelle Produktfoto, Porträts und Details zu einer Präsentation zusammen.

![MONO-Kopfhörer, Porträts und Detailaufnahmen auf der Design-Leinwand](../assets/oss/design-canvas.webp)

### Video-Leinwand (Beta) · Vom Storyboard zum Kurzfilm

**Summer Swing**　▶ [5-Sekunden-Film ansehen](https://berryon.ai/home-v2/studio/ball.mp4) · [Dein erstes Video erstellen](../node-flow/quickstart.md)

Zeige **1,25 Sekunden** lang den Blick des Schlagmanns. Wechsle für den Schwung **3,75 Sekunden** in die Totale. Verbinde Text-, Bild- und Videoknoten, prüfe die Reihenfolge im Storyboard und schneide die Szenen auf der Zeitleiste. Ergänze Untertitel oder eine Tonspur und exportiere den Film im Browser als MP4.

![Verbundene Knoten und beide Einstellungen von Summer Swing auf der Zeitleiste](../assets/oss/video-canvas.webp)

## Erste Schritte

### Berryon Cloud nutzen

Starte mit 1 US-Dollar Guthaben im Browser, ohne Abo oder eigenen API-Schlüssel. Vor der Generierung siehst du den Preis. Vom Guthaben werden der API-Preis des Anbieters und 20 % Plattformgebühr abgezogen. [Berryon Cloud ausprobieren](https://berryon.ai/) · [Preise ansehen](https://berryon.ai/compare-pricing)

### Lokal mit Docker starten

[![Docker Self-Host](https://img.shields.io/badge/Self--Host-Docker_Compose-2496ED.svg)](../self-hosting.md)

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
<summary>fal.ai (<code>FAL_KEY</code>) · 19 Bildmodelle, 16 Videomodelle</summary>

- **Bilder** — Nano Banana 2, 2.1, 3, Pro · GPT Image 2, 2.5 Flare, 2.5 Sunburst, 2.6 Flare, 2.6 Sunburst · Seedream 4.5, 5 Lite, 5 Pro, 5.5 · FLUX.2 Pro, FLUX.3 Image, FLUX.3 Image Klein · Kling Image 4.0, Kling Image 4.0 Long Image · Ideogram 4.5
- **Videos** — Veo 3.1, 3.1 Fast · Kling 3.0 Pro, 4.5 Preview · Seedance 1.5 Pro, 2.0, 2.0 Fast, 2.5, 2.5 Flash · MiniMax H3 · Grok Imagine Video 1.5 · Happy Horse · MAGI-2 · HappyWan, HappyWan Prime · Meta Muse Video 2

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

Starte Docker mit Compose ab v2.20 (auch mit OrbStack möglich). Verwende Node.js 24 und pnpm 12.5.1 und führe diese Befehle im Stammverzeichnis des Repositorys aus.

```sh
corepack enable
corepack pnpm@12.5.1 install
pnpm dev
```

`pnpm dev` kopiert bei Bedarf die Beispiel-Umgebungsdateien der [API](../../apps/api/.env.example) und des [Web-Clients](../../apps/web/.env.example), startet PostgreSQL und den RustFS-Objektspeicher in Docker, sofern sie noch nicht erreichbar sind, wendet die Datenbankmigrationen an und startet API, Web-App und Generierungs-Worker gemeinsam. Die Beispieldateien melden dich als lokalen Dev User an und richten den lokalen Medienspeicher ein, sodass Bild-Uploads und die Medienanzeige ohne manuelle Schritte funktionieren. Öffne die Web-Adresse, die Portless im Terminal ausgibt.

## Lizenz

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL--3.0--only-blue.svg)](../../LICENSE)
[![Commercial License](https://img.shields.io/badge/Enterprise-Commercial_License-black.svg)](../../COMMERCIAL-LICENSE.md)

Berryon ist unter der [AGPL-3.0-only](../../LICENSE) oder mit einer [kommerziellen Lizenz](../../COMMERCIAL-LICENSE.md) von [DUMBOTECH LTD](https://berryon.ai/enterprise) erhältlich. Bei Fragen zur kommerziellen Lizenz wende dich an `enterprise@berryon.ai`. Externe Mitwirkende müssen dem [CLA](../../CLA.md) zustimmen.

<sub>Berryon ist ein unabhängiges Projekt und steht in keiner Verbindung zu Lovart oder TapNow.</sub>
