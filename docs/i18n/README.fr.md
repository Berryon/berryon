<div align="center">

<img src="../../apps/web/public/web-app-manifest-192x192.png" width="72" height="72" alt="" />

# Berryon

**Un espace de travail pour la création graphique et vidéo avec l’IA**

Berryon est une alternative open source à Lovart + TapNow. Composez une affiche sur une toile infinie ou reliez des modèles d’IA pour créer un court métrage plan par plan.

[Essayer Berryon Cloud](https://berryon.ai) · [Démarrer en local avec Docker](#démarrer-en-local-avec-docker)

[English](../../README.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | [한국어](README.ko.md) | [Español](README.es.md) | **Français** | [Deutsch](README.de.md)

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL--3.0--only-blue.svg)](../../LICENSE)
[![Commercial License](https://img.shields.io/badge/Enterprise-Commercial_License-black.svg)](../../COMMERCIAL-LICENSE.md)
[![Docker Self-Host](https://img.shields.io/badge/Self--Host-Docker_Compose-2496ED.svg)](../self-hosting.md)

</div>

## Ce que vous pouvez créer

### Toile de création graphique

Pour réaliser une affiche de produit, disposez photos, textes et éléments de votre identité visuelle sur une toile infinie. Donnez à l’agent de design une image de référence ou une planche d’inspiration, puis comparez ses propositions côte à côte.

![Créations et images de référence sur la toile de création graphique](../assets/oss/infinite-design-canvas.png)

### Toile vidéo (bêta)

Reliez un nœud de texte à un nœud d’image pour créer une image clé, puis utilisez-la pour générer un plan. Organisez les plans dans le storyboard, ajoutez les sous-titres et la voix off sur la ligne de temps, puis exportez le film depuis votre navigateur. [Créez votre première vidéo](../node-flow/quickstart.md)

![Nœuds reliés et montage du film sur la toile vidéo](../assets/oss/node-flow-beta.png)

## Premiers pas

### Utiliser Berryon Cloud

[Connectez-vous à Berryon Cloud](https://berryon.ai) pour commencer sans installation ni clé API personnelle. Chaque génération est déduite de votre solde prépayé au tarif du fournisseur, majoré de 20 % de frais de plateforme. [Consulter les tarifs](https://berryon.ai/compare-pricing)

### Démarrer en local avec Docker

Vous pouvez travailler sur les deux toiles et exporter vos créations sans GPU ni clé API.

#### 1. Démarrer Berryon

Installez Git, un interpréteur de commandes POSIX (`sh`) et Docker avec Compose v2.20 ou une version ultérieure. Démarrez Docker, puis exécutez les commandes suivantes.

```sh
git clone https://github.com/Berryon/berryon.git
cd berryon
sh scripts/setup-selfhost.sh
```

Le script génère les secrets locaux dans `.env.selfhost` et démarre l’application. Gardez ce fichier confidentiel.

#### 2. Se connecter et ouvrir un exemple

Ouvrez [localhost:8080](http://localhost:8080), saisissez votre adresse e-mail et demandez un code de connexion. Retrouvez le code à six chiffres dans les journaux de l’API locale. Gardez ces journaux confidentiels.

```sh
docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost logs --tail 60 api
```

Une fois connecté, [choisissez l’un des quatre projets d’exemple](http://localhost:8080/examples/). Chaque projet s’ouvre sous forme de copie modifiable. Essayez de changer le titre de l’affiche du café **Marea** ou de modifier un sous-titre dans **Orbit** avant d’exporter le court métrage.

#### 3. Activer la génération par IA (facultatif)

Ajoutez les clés nécessaires dans `.env.selfhost`, puis relancez `sh scripts/setup-selfhost.sh`. Une seule clé suffit pour générer des images et des vidéos. Pour utiliser aussi l’agent de design ou l’aide à la rédaction dans les nœuds de texte, ajoutez la clé d’un modèle de langage.

| Fonctionnalité | Choisissez une clé par ligne |
| --- | --- |
| Génération d’images et de vidéos | `FAL_KEY` ou `APIMART_API_KEY` |
| Agent de design et aide à la rédaction par IA | `OPENAI_API_KEY` ou `ANTHROPIC_API_KEY` |

<details>
<summary>fal.ai (<code>FAL_KEY</code>) · 19 modèles d’image et 15 de vidéo</summary>

- **Images** — Nano Banana 2, 2.1, 3, Pro · GPT Image 2, 2.5 Flare, 2.5 Sunburst, 2.6 Flare, 2.6 Sunburst · Seedream 4.5, 5 Lite, 5 Pro, 5.5 · FLUX.2 Pro, FLUX.3 Image, FLUX.3 Image Klein · Kling Image 4.0, Kling Image 4.0 Long Image · Ideogram 4.5
- **Vidéos** — Veo 3.1, 3.1 Fast · Kling 3.0 Pro, 4.5 Preview · Seedance 1.5 Pro, 2.0, 2.0 Fast, 2.5, 2.5 Flash · MiniMax H3 · Grok Imagine Video 1.5 · Happy Horse · MAGI-2 · HappyWan, HappyWan Prime

</details>

<details>
<summary>APIMart (<code>APIMART_API_KEY</code>) · 22 modèles d’image et 15 de vidéo</summary>

- **Images** — Nano Banana 2, 2.1, 3, Pro · GPT Image 2, 2.5 Flare, 2.5 Sunburst, 2.6 Flare, 2.6 Sunburst · Seedream 4.5, 5 Lite, 5 Pro, 5.5 · FLUX.2 Pro, FLUX.3 Image, FLUX.3 Image Klein · Kling Image 4.0, Kling Image 4.0 Long Image · Midjourney v7, v8.1, v8.2 · GPT Image 1.5
- **Vidéos** — Veo 3.1, 3.1 Fast · Kling 3.0 Pro, 4.5 Preview · Seedance 1.5 Pro, 2.0, 2.0 Fast, 2.5, 2.5 Flash · MiniMax H3 · Grok Imagine Video 1.5 · Happy Horse · MAGI-2 · HappyWan, HappyWan Prime

</details>

Avec Docker, les projets sont stockés dans PostgreSQL et les fichiers multimédias dans RustFS. Lors de chaque génération, le fournisseur reçoit les consignes et les références nécessaires à la demande. Vous payez directement le fournisseur. Berryon ne prélève aucune commission.

[Guide d’auto-hébergement](../self-hosting.md) · [Exemples de configuration des clés](../self-hosting.md#provider-keys) · [Entrées acceptées par modèle](../self-hosting.md#media-model-coverage)

## Développement

### Structure du dépôt

| Répertoire | Rôle |
| --- | --- |
| `apps/web` | Application React avec la toile de création graphique et la toile vidéo |
| `apps/api` | API Hono pour l’authentification, les projets et les demandes de génération |
| `apps/worker` | Traite les tâches de génération et enregistre les médias obtenus |
| `packages/shared` | Schémas partagés, capacités des modèles et tarifs |
| `packages/generation-core` | Requêtes aux fournisseurs et calcul des montants à facturer |

### Lancer l’environnement de développement

Utilisez Node.js 24 et pnpm 12.5.1. Configurez les fichiers d’environnement à partir des exemples de l’[API](../../apps/api/.env.example) et de l’[application web](../../apps/web/.env.example), puis exécutez ces commandes à la racine du dépôt.

```sh
corepack enable
corepack pnpm@12.5.1 install
docker compose -f docker-compose.yml up -d --wait db
pnpm db:migrate
```

Lancez `pnpm dev:api`, `pnpm dev:web` et `pnpm dev:worker` dans trois terminaux distincts.

## Licence

Berryon est disponible sous licence [AGPL-3.0-only](../../LICENSE) ou sous [licence commerciale](../../COMMERCIAL-LICENSE.md) auprès de [DUMBOTECH LTD](https://berryon.ai/enterprise). Pour toute question sur les licences commerciales, écrivez à `enterprise@berryon.ai`. Toute contribution externe nécessite l’acceptation du [CLA](../../CLA.md).

<sub>Berryon est un projet indépendant sans affiliation avec Lovart ou TapNow.</sub>
