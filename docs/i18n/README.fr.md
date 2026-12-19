<h1 align="center"><img src="../../apps/web/public/web-app-manifest-192x192.png" width="42" height="42" alt="" /> Berryon</h1>

<div align="center">

**Une alternative open source à Lovart + TapNow**

Créez une campagne de marque sur une toile infinie. Réalisez des courts métrages et des séries plan par plan sur la toile vidéo.

**[Essayer Berryon Cloud](https://berryon.ai/)**　·　**[Démarrer en local avec Docker](#démarrer-en-local-avec-docker)**　·　[Voir le film de 5 secondes](https://berryon.ai/home-v2/studio/ball.mp4)

<a href="https://berryon.ai/#design"><img src="../assets/oss/mono-silver.webp" width="49%" alt="MONO · Collection Silver" /></a>
<a href="https://berryon.ai/home-v2/studio/ball.mp4"><img src="../assets/oss/summer-swing.webp" width="49%" alt="Summer Swing" /></a>

[English](../../README.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | [한국어](README.ko.md) | [Español](README.es.md) | **Français** | [Deutsch](README.de.md)

</div>

## Ce que vous pouvez créer

### Toile de création graphique · De la photo de produit à la campagne

**MONO · Collection Silver**　[Découvrir la campagne ↗](https://berryon.ai/#design)

Déposez une photo du casque sur la toile. Demandez trois éclairages à **l’agent de design** et comparez les résultats côte à côte. Affinez les reflets métalliques de l’écouteur, puis composez une planche avec la photo du produit, les portraits et les détails.

![Photos du casque MONO, portraits et gros plans sur la toile de création](../assets/oss/design-canvas.webp)

### Toile vidéo (bêta) · Du storyboard au court métrage

**Summer Swing**　▶ [Voir le film de 5 secondes](https://berryon.ai/home-v2/studio/ball.mp4) · [Créez votre première vidéo](../node-flow/quickstart.md)

Gardez le regard du batteur en gros plan pendant **1,25 seconde**. Passez au plan large pendant **3,75 secondes** pour la frappe. Reliez les nœuds de texte, d’image et de vidéo, vérifiez l’ordre des plans dans le storyboard et ajustez le montage sur la piste chronologique. Ajoutez des sous-titres ou une voix off et exportez le MP4 dans votre navigateur.

![Nœuds et montage des deux plans de Summer Swing](../assets/oss/video-canvas.webp)

## Premiers pas

### Utiliser Berryon Cloud

Commencez dans votre navigateur avec 1 USD de crédit, sans abonnement ni clé API personnelle. Le prix s’affiche avant la génération. Le tarif API du fournisseur, majoré de 20 % de frais de plateforme, est déduit de votre solde prépayé. [Essayer Berryon Cloud](https://berryon.ai/) · [Consulter les tarifs](https://berryon.ai/compare-pricing)

### Démarrer en local avec Docker

[![Docker Self-Host](https://img.shields.io/badge/Self--Host-Docker_Compose-2496ED.svg)](../self-hosting.md)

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
<summary>fal.ai (<code>FAL_KEY</code>) · 19 modèles d’image et 16 de vidéo</summary>

- **Images** — Nano Banana 2, 2.1, 3, Pro · GPT Image 2, 2.5 Flare, 2.5 Sunburst, 2.6 Flare, 2.6 Sunburst · Seedream 4.5, 5 Lite, 5 Pro, 5.5 · FLUX.2 Pro, FLUX.3 Image, FLUX.3 Image Klein · Kling Image 4.0, Kling Image 4.0 Long Image · Ideogram 4.5
- **Vidéos** — Veo 3.1, 3.1 Fast · Kling 3.0 Pro, 4.5 Preview · Seedance 1.5 Pro, 2.0, 2.0 Fast, 2.5, 2.5 Flash · MiniMax H3 · Grok Imagine Video 1.5 · Happy Horse · MAGI-2 · HappyWan, HappyWan Prime · Meta Muse Video 2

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

Démarrez Docker avec Compose v2.20 ou ultérieur (OrbStack convient aussi). Utilisez Node.js 24 et pnpm 12.5.1, puis exécutez ces commandes depuis la racine du dépôt.

```sh
corepack enable
corepack pnpm@12.5.1 install
pnpm dev
```

`pnpm dev` copie si nécessaire les fichiers d'environnement d'exemple de l'[API](../../apps/api/.env.example) et de l'[application web](../../apps/web/.env.example), démarre PostgreSQL et le stockage d'objets RustFS dans Docker lorsqu'ils ne sont pas déjà disponibles, applique les migrations de la base de données et lance ensemble l'API, l'application web et le worker de génération. Les fichiers d'exemple vous connectent en tant que Dev User local et configurent le stockage multimédia local : l'import d'images et l'affichage des médias fonctionnent sans configuration manuelle. Ouvrez l'URL web affichée par Portless dans le terminal.

## Licence

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL--3.0--only-blue.svg)](../../LICENSE)
[![Commercial License](https://img.shields.io/badge/Enterprise-Commercial_License-black.svg)](../../COMMERCIAL-LICENSE.md)

Berryon est disponible sous licence [AGPL-3.0-only](../../LICENSE) ou sous [licence commerciale](../../COMMERCIAL-LICENSE.md) auprès de [DUMBOTECH LTD](https://berryon.ai/enterprise). Pour toute question sur les licences commerciales, écrivez à `enterprise@berryon.ai`. Toute contribution externe nécessite l’acceptation du [CLA](../../CLA.md).

<sub>Berryon est un projet indépendant sans affiliation avec Lovart ou TapNow.</sub>
