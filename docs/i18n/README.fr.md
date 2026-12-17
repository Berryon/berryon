<div align="center">

# Berryon

### Une alternative open source à Lovart + TapNow

Créez vos visuels sur une toile infinie. Reliez des nœuds de texte, d’image, de vidéo et d’audio pour monter un court métrage plan par plan.

[English](../../README.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | [한국어](README.ko.md) | [Español](README.es.md) | **Français** | [Deutsch](README.de.md)

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL--3.0--only-blue.svg)](../../LICENSE)
[![Commercial License](https://img.shields.io/badge/Enterprise-Commercial_License-black.svg)](../../COMMERCIAL-LICENSE.md)
[![Docker Self-Host](https://img.shields.io/badge/Self--Host-Docker_Compose-2496ED.svg)](../self-hosting.md)

[Essayer Berryon Cloud](https://berryon.ai) · [Déployer avec Docker](../self-hosting.md) · [Première vidéo](../node-flow/quickstart.md) · [Tarification Transparente](https://berryon.ai/compare-pricing)

</div>

## Éditeur vidéo (bêta)

Toute personne connectée peut ouvrir l’éditeur via **New → Video**. Reliez un nœud de texte à un nœud d’image pour préparer une image clé, puis reliez l’image à un nœud vidéo. Vérifiez les plans dans le storyboard, ajustez la voix off et les sous-titres sur la piste de montage et exportez le film dans votre navigateur.

Aucune clé de modèle n’est nécessaire pour modifier et relier les nœuds. Dans cette bêta, vous construisez le graphe à la main. **Flow Agent est désactivé.** La publication et la gestion des modèles de projet sont réservées aux administrateurs.

![Nœuds connectés et panneau de montage dans l’éditeur vidéo de Berryon](../assets/oss/node-flow-beta.png)

## Démarrer en local avec Docker

Installez Git, un shell POSIX (`sh`) et Docker avec Compose v2.20 ou une version ultérieure. Démarrez Docker et exécutez ces commandes dans un terminal.

```sh
git clone https://github.com/Berryon/berryon.git
cd berryon
sh scripts/setup-selfhost.sh
```

Le script crée `.env.selfhost` avec des secrets aléatoires et démarre les services. Il conserve toute configuration existante. Gardez ce fichier confidentiel et sauvegardez-le avec vos données. Prévoyez du temps pour télécharger les images et les dépendances lors de la première installation.

Ouvrez [localhost:8080](http://localhost:8080), saisissez votre adresse e-mail et demandez un code de connexion. Avec les paramètres locaux par défaut, le code à six chiffres se trouve dans les journaux de l’API. Gardez ces journaux confidentiels.

```sh
docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost logs --tail 60 api
```

Après connexion, ouvrez les [exemples locaux](http://localhost:8080/examples/). Choisissez l’un des quatre projets fournis pour créer une copie modifiable de l’original dans votre espace de travail. Aucune clé API n’est nécessaire.

Pour partir de zéro, choisissez **New → Video**, ajoutez un nœud de texte et saisissez une phrase. Lorsque **Saved** apparaît, rouvrez le projet dans **Video → My videos**.

### Combien de clés API faut-il ?

Le montage et l’export en local ne nécessitent aucune clé. Pour utiliser l’IA, modifiez `.env.selfhost` puis relancez `sh scripts/setup-selfhost.sh`. Le fournisseur facture les générations.

- **Images et vidéos** — Une seule clé suffit pour les deux. Renseignez `FAL_KEY` ou `APIMART_API_KEY` et consultez les [entrées acceptées et les limites](../self-hosting.md#media-model-coverage).
- **Agent de conception et rédaction dans les nœuds de texte** — Ajoutez `OPENAI_API_KEY` ou `ANTHROPIC_API_KEY`. Les URL officielles et les modèles par défaut sont préremplis. Pour un service compatible, indiquez sa clé, son URL et son modèle.

<details>
<summary>fal.ai (<code>FAL_KEY</code>) · 19 modèles d’image et 15 de vidéo</summary>

- **Images** — Nano Banana 2, 2.1, 3, Pro · GPT Image 2, 2.5 Flare, 2.5 Sunburst, 2.6 Flare, 2.6 Sunburst · Seedream 4.5, 5 Lite, 5 Pro, 5.5 · FLUX.2 Pro, FLUX.3 Image, FLUX.3 Image Klein · Kling Image 4.0, Kling Image 4.0 Long Image · Ideogram 4.5
- **Vidéos** — Veo 3.1, 3.1 Fast · Kling 3.0 Pro, 4.5 Preview · Seedance 1.5 Pro, 2.0, 2.0 Fast, 2.5, 2.5 Flash · MiniMax H3 · Grok Imagine Video 1.5 · Happy Horse · MAGI-2 · HappyWan, HappyWan Prime

</details>

<details>
<summary>APIMart (<code>APIMART_API_KEY</code>) · 22 modèles d’image et 15 de vidéo</summary>

- **Images** — Nano Banana 2, 2.1, 3, Pro · GPT Image 2, 2.5 Flare, 2.5 Sunburst, 2.6 Flare, 2.6 Sunburst · Seedream 4.5, 5 Lite, 5 Pro, 5.5 · FLUX.2 Pro, FLUX.3 Image, FLUX.3 Image Klein · Kling Image 4.0, Kling Image 4.0 Long Image · Midjourney v7, v8.1, v8.2 · GPT Image 1.5
- **Vidéos** — Veo 3.1, 3.1 Fast · Kling 3.0 Pro, 4.5 Preview · Seedance 1.5 Pro, 2.0, 2.0 Fast, 2.5, 2.5 Flash · MiniMax H3 · Grok Imagine Video 1.5 · Happy Horse · MAGI-2 · HappyWan, HappyWan Prime

Vérifiez que votre compte a accès aux anciennes API de GPT Image 1.5 et Seedance 1.5 Pro.

</details>

[Quatre combinaisons, exemples et conseils de mise à niveau](../self-hosting.md#provider-keys)

<details>
<summary>Configurer avant le démarrage</summary>

Au lieu de lancer l’installation complète, exécutez ces deux commandes à la racine du dépôt. Vous pouvez modifier `.env.selfhost` entre les deux. La première commande génère les secrets. Pour les définir manuellement, lancez `openssl rand -hex 32` dans le terminal pour chaque secret et collez uniquement le résultat dans le fichier. Utilisez le même mot de passe dans `POSTGRES_PASSWORD` et `DATABASE_URL`.

```sh
sh scripts/setup-selfhost.sh --init-only
```

```sh
sh scripts/setup-selfhost.sh
```

</details>

## Création graphique

Organisez vos références, vos éléments de marque et vos mises en page sur une toile infinie. Après avoir configuré un modèle, demandez à l’agent de créer des variantes à partir d’un kit de marque, d’une planche d’inspiration ou d’un élément de la toile.

![Toile de création graphique de Berryon](../assets/oss/infinite-design-canvas.png)

## Modèles, coûts et données

**Auto-hébergement (BYOK)** — Ajoutez vos clés dans **Settings → API Keys (BYOK)**. Vous payez directement le fournisseur et prenez en charge votre infrastructure. Berryon ne prélève aucuns frais de plateforme.

**Berryon Cloud** — Le prix du fournisseur, majoré de **20 %** de frais de plateforme, est déduit de votre solde prépayé. Vérifiez l’estimation avant de lancer un lot. Les tâches déjà soumises peuvent rester facturées après l’arrêt de la file.

**Données** — Par défaut, Docker stocke les projets dans PostgreSQL et les fichiers multimédias dans RustFS. Si vous utilisez un modèle externe, son fournisseur reçoit les consignes et les médias de référence nécessaires à la requête.

**Export** — Pour le MP4, privilégiez Chrome ou Edge sur ordinateur. Si le navigateur ne prend pas en charge les fonctions H.264 ou AAC requises, l’export peut se faire en WebM.

![Configuration des fournisseurs en auto-hébergement](../assets/oss/selfhost-byok-settings.png)

## Architecture

Docker lance cinq services. Caddy sert l’application web et relaie les requêtes vers l’API et les médias. L’API et le processus de traitement partagent PostgreSQL et un stockage compatible S3.

| Paquet / Application | Rôle |
| :--- | :--- |
| `apps/web` | Interface React 19 + React Router v8, Canevas Infini tldraw, Node Flow & Storyboard, Paramètres BYOK |
| `apps/api` | Hono REST/SSE API, Drizzle ORM, Better Auth, AES-256-GCM (BYOK) |
| `apps/worker` | Consommateur local des tâches de génération et matérialisation directe vers RustFS / S3 |
| `packages/shared` | Schémas Zod partagés, calculs de solde et tarifs, catalogues de capacités modèles |
| `packages/generation-core` | Contrats unifiés d'exécution et règlement pour APIMart et fal.ai |

## Développement Monorepo Local

Node.js 24 · pnpm 12.5.1

Pour le développement local, préparez les fichiers d’environnement de [l’API](../../apps/api/.env.example) et du [Web](../../apps/web/.env.example). Lancez les trois processus de développement dans des terminaux distincts.

```bash
corepack enable
corepack pnpm@12.5.1 install
pnpm docker:up          # Démarrer PostgreSQL local
pnpm db:migrate
pnpm dev:api            # Démarrer l'API Hono
pnpm dev:web            # Démarrer l'application React Router
pnpm dev:worker         # Démarrer le worker de génération local
```

## Licences et Usage Entreprise

Berryon est disponible sous [AGPL-3.0-only](../../LICENSE) ou sous [licence commerciale](../../COMMERCIAL-LICENSE.md) auprès de [DUMBOTECH LTD](https://berryon.ai/enterprise). Pour les demandes commerciales, contactez `enterprise@berryon.ai`. Toute contribution externe nécessite l’acceptation du [CLA](../../CLA.md).

<sub>Berryon est un projet indépendant sans affiliation avec Lovart ou TapNow.</sub>
