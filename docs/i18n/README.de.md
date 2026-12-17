<div align="center">

# Berryon

### Eine Open-Source-Alternative zu Lovart + TapNow

Gestalte Motive auf einer unendlichen Leinwand. Verbinde Text-, Bild-, Video- und Audioknoten und erstelle Szene für Szene einen Kurzfilm.

[English](../../README.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | [한국어](README.ko.md) | [Español](README.es.md) | [Français](README.fr.md) | **Deutsch**

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL--3.0--only-blue.svg)](../../LICENSE)
[![Commercial License](https://img.shields.io/badge/Enterprise-Commercial_License-black.svg)](../../COMMERCIAL-LICENSE.md)
[![Docker Self-Host](https://img.shields.io/badge/Self--Host-Docker_Compose-2496ED.svg)](../self-hosting.md)

[Berryon Cloud ausprobieren](https://berryon.ai) · [Mit Docker selbst hosten](../self-hosting.md) · [Erstes Video](../node-flow/quickstart.md) · [Transparente Preise](https://berryon.ai/compare-pricing)

</div>

## Videoeditor (Beta)

Wer angemeldet ist, kann den Editor über **New → Video** öffnen. Verbinde einen Textknoten mit einem Bildknoten, um ein Schlüsselbild zu entwerfen. Verbinde dann das Bild mit einem Videoknoten. Prüfe die Einstellungen im Storyboard, passe Sprechertext und Untertitel auf der Zeitleiste an und exportiere den Film im Browser.

Zum Bearbeiten und Verbinden von Knoten brauchst du keinen Modellschlüssel. In der Beta stellst du den Ablauf von Hand zusammen. **Flow Agent ist deaktiviert.** Nur Administratoren können offizielle Vorlagen veröffentlichen und verwalten.

![Verbundene Knoten und Filmschnitt im Videoeditor von Berryon](../assets/oss/node-flow-beta.png)

## Lokal mit Docker starten

Du brauchst Git, eine POSIX-Shell (`sh`) und Docker mit Compose ab Version 2.20. Starte Docker und führe diese Befehle im Terminal aus.

```sh
git clone https://github.com/Berryon/berryon.git
cd berryon
sh scripts/setup-selfhost.sh
```

Das Skript erstellt `.env.selfhost` mit zufällig erzeugten Zugangsdaten und startet die Dienste. Bestehende Einstellungen bleiben erhalten. Bewahre die Datei vertraulich auf und sichere sie zusammen mit deinen Daten. Beim ersten Start werden Images und Abhängigkeiten heruntergeladen, was einige Zeit dauern kann.

Öffne [localhost:8080](http://localhost:8080) und fordere mit deiner E-Mail-Adresse einen Anmeldecode an. In der lokalen Standardkonfiguration findest du den sechsstelligen Code im API-Protokoll. Halte die Protokolle vertraulich.

```sh
docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost logs --tail 60 api
```

Öffne nach der Anmeldung die [lokalen Beispiele](http://localhost:8080/examples/). Wähle eines der vier Beispielprojekte, um eine bearbeitbare Kopie des Originals in deinem Arbeitsbereich anzulegen. Dafür brauchst du keinen API-Schlüssel.

Für eine leere Leinwand wähle **New → Video**, füge einen Textknoten hinzu und schreibe einen Satz. Sobald **Saved** erscheint, öffne das Projekt erneut unter **Video → My videos**.

### Wie viele API-Schlüssel brauche ich?

Lokales Bearbeiten und Exportieren geht ohne Schlüssel. Für KI-Funktionen bearbeite `.env.selfhost` und führe `sh scripts/setup-selfhost.sh` erneut aus. Die Anbieter rechnen die Generierung direkt ab.

- **Bilder und Videos** — Ein Schlüssel genügt für beides. Setze `FAL_KEY` oder `APIMART_API_KEY` und prüfe die [Eingabeformate und Grenzen](../self-hosting.md#media-model-coverage).
- **Design-Agent und KI in Textknoten** — Ergänze `OPENAI_API_KEY` oder `ANTHROPIC_API_KEY`. Die offiziellen URLs und Standardmodelle sind voreingestellt. Für einen kompatiblen Dienst gib dessen Schlüssel, URL und Modell zusammen an.

<details>
<summary>fal.ai (<code>FAL_KEY</code>) · 19 Bildmodelle, 15 Videomodelle</summary>

- **Bilder** — Nano Banana 2, 2.1, 3, Pro · GPT Image 2, 2.5 Flare, 2.5 Sunburst, 2.6 Flare, 2.6 Sunburst · Seedream 4.5, 5 Lite, 5 Pro, 5.5 · FLUX.2 Pro, FLUX.3 Image, FLUX.3 Image Klein · Kling Image 4.0, Kling Image 4.0 Long Image · Ideogram 4.5
- **Videos** — Veo 3.1, 3.1 Fast · Kling 3.0 Pro, 4.5 Preview · Seedance 1.5 Pro, 2.0, 2.0 Fast, 2.5, 2.5 Flash · MiniMax H3 · Grok Imagine Video 1.5 · Happy Horse · MAGI-2 · HappyWan, HappyWan Prime

</details>

<details>
<summary>APIMart (<code>APIMART_API_KEY</code>) · 22 Bildmodelle, 15 Videomodelle</summary>

- **Bilder** — Nano Banana 2, 2.1, 3, Pro · GPT Image 2, 2.5 Flare, 2.5 Sunburst, 2.6 Flare, 2.6 Sunburst · Seedream 4.5, 5 Lite, 5 Pro, 5.5 · FLUX.2 Pro, FLUX.3 Image, FLUX.3 Image Klein · Kling Image 4.0, Kling Image 4.0 Long Image · Midjourney v7, v8.1, v8.2 · GPT Image 1.5
- **Videos** — Veo 3.1, 3.1 Fast · Kling 3.0 Pro, 4.5 Preview · Seedance 1.5 Pro, 2.0, 2.0 Fast, 2.5, 2.5 Flash · MiniMax H3 · Grok Imagine Video 1.5 · Happy Horse · MAGI-2 · HappyWan, HappyWan Prime

Prüfe, ob dein Konto die älteren Endpunkte für GPT Image 1.5 und Seedance 1.5 Pro nutzen kann.

</details>

[Alle vier Kombinationen, Beispiele und Hinweise zum Upgrade](../self-hosting.md#provider-keys)

<details>
<summary>Vor dem Start konfigurieren</summary>

Führe statt der kompletten Einrichtung diese Befehle im Stammverzeichnis des Repositorys aus. Dazwischen kannst du `.env.selfhost` bearbeiten. Der erste Befehl erzeugt die Schlüssel automatisch. Für eigene Schlüssel führe pro Schlüssel einmal `openssl rand -hex 32` im Terminal aus und füge nur das Ergebnis in die Datei ein. Das Passwort in `DATABASE_URL` muss mit `POSTGRES_PASSWORD` übereinstimmen.

```sh
sh scripts/setup-selfhost.sh --init-only
```

```sh
sh scripts/setup-selfhost.sh
```

</details>

## Design

Ordne Referenzbilder, Markenmaterial und Entwürfe auf einer unendlichen Leinwand an. Nach der Modellkonfiguration kannst du den Design-Agenten bitten, auf Basis eines Brand Kits, eines Moodboards oder einer Referenz auf der Leinwand Varianten zu erstellen.

![Design-Leinwand von Berryon](../assets/oss/infinite-design-canvas.png)

## Modelle, Kosten und Daten

**Selbst gehostet (BYOK)** — Hinterlege deine Schlüssel unter **Settings → API Keys (BYOK)**. Du zahlst direkt an den Anbieter und trägst die Kosten für deine Infrastruktur. Berryon erhebt keine Plattformgebühr.

**Berryon Cloud** — Vom Prepaid-Guthaben werden der Anbieterpreis und eine Plattformgebühr von **20 %** des Anbieterpreises abgezogen. Prüfe die Kostenschätzung vor der Stapelverarbeitung. Bereits übermittelte Aufträge können auch nach dem Stoppen der Warteschlange Kosten verursachen.

**Datenfluss** — Die Docker-Standardkonfiguration speichert Projekte in PostgreSQL und Medien in RustFS. Bei externen Modellen erhält der Anbieter die für die Anfrage benötigten Prompts und Referenzmedien.

**Export** — Für MP4 empfehlen wir Chrome oder Edge auf dem Desktop. Fehlt dem Browser die nötige H.264- oder AAC-Unterstützung, kann der Export auf WebM ausweichen.

![Anbietereinstellungen für die selbst gehostete Version](../assets/oss/selfhost-byok-settings.png)

## Architektur

Docker startet fünf Dienste. Caddy liefert die Webanwendung aus und leitet API- und Medienanfragen weiter. API und Worker nutzen gemeinsam PostgreSQL und einen S3-kompatiblen Speicher.

| Paket / App | Aufgabe |
| :--- | :--- |
| `apps/web` | React 19 + React Router v8 UI, tldraw Unendlicher Canvas, Node Flow & Storyboard UI, BYOK-Einstellungen |
| `apps/api` | Hono REST/SSE API, Drizzle ORM, Better Auth, AES-256-GCM (BYOK) |
| `apps/worker` | Lokaler Generierungs-Job-Worker und direkte Speicherung in RustFS / S3 |
| `packages/shared` | Gemeinsame Zod-Schemas, Guthaben- & Preisberechnung, Modellkataloge |
| `packages/generation-core` | Einheitliche Auftrags- und Abrechnungsverträge für APIMart und fal.ai |

## Lokale Monorepo-Entwicklung

Node.js 24 · pnpm 12.5.1

Richte für die lokale Entwicklung zuerst die Umgebungsdateien für [API](../../apps/api/.env.example) und [Web](../../apps/web/.env.example) ein. Starte die drei Entwicklungsprozesse in getrennten Terminals.

```bash
corepack enable
corepack pnpm@12.5.1 install
pnpm docker:up          # Lokales PostgreSQL starten
pnpm db:migrate
pnpm dev:api            # Hono API starten
pnpm dev:web            # React Router Web-App starten
pnpm dev:worker         # Lokalen Generierungs-Worker starten
```

## Lizenzierung & Kommerzielle Nutzung

Berryon ist unter [AGPL-3.0-only](../../LICENSE) oder mit einer [kommerziellen Lizenz](../../COMMERCIAL-LICENSE.md) von [DUMBOTECH LTD](https://berryon.ai/enterprise) erhältlich. Anfragen zu kommerziellen Lizenzen gehen an `enterprise@berryon.ai`. Externe Beiträge erfordern die Zustimmung zum [CLA](../../CLA.md).

<sub>Berryon ist ein unabhängiges Projekt und steht in keiner Verbindung zu Lovart oder TapNow.</sub>
