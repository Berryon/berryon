<div align="center">

# Berryon

### Alternative Open Source et Auto-Hébergeable à Lovart + Libtv*

**Espace de Création IA à Double Canevas : Canevas Infini avec Agent Design + Pipeline Visuel Node Flow & Storyboard, avec BYOK et Souveraineté Totale des Données**

[English](../../README.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | [한국어](README.ko.md) | [Español](README.es.md) | **Français** | [Deutsch](README.de.md)

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL--3.0--only-blue.svg)](../../LICENSE)
[![Commercial License](https://img.shields.io/badge/Enterprise-Commercial_License-black.svg)](../../COMMERCIAL-LICENSE.md)
[![Docker Self-Host](https://img.shields.io/badge/Self--Host-Docker_Compose-2496ED.svg)](#démarrage-rapide--auto-hébergement-docker-compose-en-3-minutes)

[Site Web](https://berryon.ai) · [Tarification Transparente](https://berryon.ai/compare-pricing) · [Entreprise](https://berryon.ai/enterprise) · [Démarrage Rapide](#démarrage-rapide--auto-hébergement-docker-compose-en-3-minutes)

</div>

---

## Pourquoi Berryon ?

Les équipes créatives IA paient souvent deux outils SaaS propriétaires et cloisonnés : un **canevas infini avec agent de design IA** (comme Lovart) pour la direction artistique et un **pipeline nodal / storyboard** (comme Libtv) pour la production vidéo multi-plans. Chacun facture des licences mensuelles par siège, et les actifs restent chez l'éditeur.

**Berryon réunit ces deux outils dans un seul espace de travail open source.** Vous le déployez en 3 minutes sur votre propre infrastructure avec Docker Compose, puis l'utilisez avec vos propres clés API (BYOK) et **0 % de marge plateforme**.

| Capacité | SaaS Propriétaires (Lovart / Libtv) | **Berryon Open Source** |
| :--- | :--- | :--- |
| **Canevas Infini & Agent Design** | Produit propriétaire séparé | **Inclus** (`/canvas/:id` : tldraw + Agent Design IA, Brand Kits, Moodboards, Skill Packs) |
| **Node Flow & Storyboard** | Abonnement distinct | **Inclus** (`/flows/:id` : DAG visuel + planificateur Flow Agent, Storyboard, File par lots, Timeline) |
| **Déploiement & Souveraineté** | Cloud fournisseur uniquement | **Auto-hébergement Docker Compose** (PostgreSQL + stockage objet compatible S3 RustFS) |
| **Clés API & Facturation** | Abonnement fixe + crédits expirants | **BYOK (0 $ de frais)** ou Cloud avec solde prépayé en USD (prix catalogue du fournisseur, sans expiration) |
| **Code Source & Extensibilité** | Code fermé | **AGPL-3.0-only** + Licences Commerciales pour forks propriétaires |

---

## Visite Guidée (Édition Docker Auto-Hébergée)

> Toutes les captures d'écran ci-dessous proviennent d'un déploiement local open source à **5 conteneurs Docker Compose** (`http://localhost:8080`).

### 1. Canevas Infini avec Agent Design *(Alternative à Lovart)*

Échangez avec l'Agent Design en combinant **Skill Packs**, **Brand Kits**, **Moodboards** et références `@` sur le canevas. L'Agent planifie vos visuels, appelle les modèles image/vidéo, stocke les médias dans votre bucket local **RustFS / S3** et les dispose sur le canevas infini **tldraw**.

![Canevas Infini avec Agent Design sous Docker local](../assets/oss/infinite-design-canvas.png)

### 2. Node Flow Visuel & Flow Agent *(Alternative à Libtv)*

Décrivez un brief publicitaire multi-plans en langage naturel et laissez **Flow Agent** assembler un graphe exécutable (`Brief Créatif -> Nœuds Image Keyframe -> Nœuds Vidéo -> Nœud Voix Off Audio`) intégrant **Storyboard**, **Outils de Cohérence**, **File par Lots** et **Timeline**.

![Node Flow Visuel et Flow Agent sous Docker local](../assets/oss/node-flow-agent.png)

### 3. BYOK (Apportez Vos Propres Clés) & Visibilité Stockage

Les Paramètres proposent 4 cartes pour vos clés personnelles : **OpenAI-Compatible** (OpenAI, DeepSeek, OpenRouter, Ollama), **Anthropic-Compatible** (Claude, MiniMax), **APIMart** et **fal.ai**. Berryon les chiffre au repos avec **AES-256-GCM**. Les clés BYOK de chaque utilisateur remplacent les valeurs par défaut de `.env.selfhost`, et des badges affichent **Self-Host Mode** et **S3 / RustFS**.

![Paramètres BYOK auto-hébergés sous Docker local](../assets/oss/selfhost-byok-settings.png)

### 4. Transparence Tarifaire Totale

Comparez les tarifs publics des fournisseurs amont avec Berryon Cloud (prix catalogue du fournisseur, `5,5 % + 0,40 $` par recharge, solde sans expiration). Sur Nano Banana 2 et Pro, le coût facturé sur Cloud (5,5 % de frais de recharge inclus, hors 0,40 $ par recharge) est **4,8x à 10,1x** inférieur aux tarifs publiés par Lovart et Renoise. Vous pouvez aussi auto-héberger via Docker + BYOK avec **0,00 $ de frais de plateforme**.

![Tarification transparente sous Docker local](../assets/oss/transparent-pricing.png)

---

## Architecture

Berryon est un monorepo TypeScript basé sur **pnpm workspaces** et **Turborepo**. La pile Docker auto-hébergée lance **5 services** derrière Caddy sur `:8080` :

```text
Navigateur (:8080)
   │
   ▼
┌──────────────────────────────┐
│  web (React 19 + Caddy)      │  ── SPA/SSR statique + proxy inverse (/api/*, /media/*)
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
   Tâches, solde, BYOK   Suivi APIMart / fal.ai & stockage
```

| Paquet / Application | Rôle |
| :--- | :--- |
| `apps/web` | Interface React 19 + React Router v8, Canevas Infini tldraw, Node Flow & Storyboard, Paramètres BYOK |
| `apps/api` | API REST/SSE Hono, Drizzle ORM, Better Auth, coffre BYOK AES-256-GCM, planificateurs Agent & Flow |
| `apps/worker` | Consommateur local des tâches de génération et matérialisation directe vers RustFS / S3 |
| `packages/shared` | Schémas Zod partagés, calculs de solde et tarifs, catalogues de capacités modèles |
| `packages/generation-core` | Contrats unifiés d'exécution et règlement pour APIMart et fal.ai |

---

## Démarrage Rapide : Auto-Hébergement Docker Compose (3 Minutes)

### Prérequis

- **Docker Engine** et **Docker Compose v2** (`docker compose version`)
- **Configuration minimale 1 clé média + 1 clé LLM** :
  - **Médias (choisissez-en un)** : `APIMART_API_KEY` *(recommandé)* **OU** `FAL_KEY` (si les deux sont définis, Berryon priorise APIMart)
  - **Agent & Flow LLM (choisissez-en un)** : **OpenAI-Compatible** (`OPENAI_API_KEY` + `OPENAI_BASE_URL` + `OPENAI_MODEL`, par ex. DeepSeek, OpenAI, OpenRouter, Ollama) **OU** **Anthropic-Compatible** (`ANTHROPIC_API_KEY` + `ANTHROPIC_BASE_URL` + `ANTHROPIC_MODEL`, par ex. Claude, MiniMax)

### 1. Cloner et Configurer l'Environnement

```bash
git clone https://github.com/Berryon/berryon.git
cd berryon
cp .env.selfhost.example .env.selfhost
```

Éditez `.env.selfhost` et renseignez les secrets requis ainsi que votre configuration minimale média + LLM :

Générez un mot de passe hexadécimal aléatoire avec `openssl rand -hex 32`. Utilisez le même résultat pour `POSTGRES_PASSWORD` et comme mot de passe dans `DATABASE_URL`.

```bash
# Secrets de sécurité et stockage obligatoires
POSTGRES_PASSWORD=change-me-strong-password
DATABASE_URL=postgresql://berryon:change-me-strong-password@postgres:5432/berryon
BETTER_AUTH_SECRET=$(openssl rand -hex 32)
BYOK_ENCRYPTION_KEY=$(openssl rand -hex 32)
S3_ACCESS_KEY_ID=berryon-s3-admin
S3_SECRET_ACCESS_KEY=change-me-strong-s3-secret

# Étape 1 : Génération Médias (CHOISISSEZ-EN UN ; si les deux sont définis, APIMart est prioritaire)
APIMART_API_KEY=sk-...
# Ou utiliser fal.ai :
# FAL_KEY=...

# Étape 2 : Agent & Flow LLM (CHOISISSEZ UN des deux protocoles)
# Option 1 : OpenAI-Compatible (exemple prêt avec DeepSeek ; compatible OpenAI / OpenRouter / Ollama)
OPENAI_API_KEY=sk-...
OPENAI_BASE_URL=https://api.deepseek.com
OPENAI_MODEL=deepseek-chat
# Option 2 : Anthropic-Compatible (Claude / MiniMax)
# ANTHROPIC_API_KEY=sk-ant-...
# ANTHROPIC_BASE_URL=https://api.anthropic.com
# ANTHROPIC_MODEL=claude-sonnet-4-6
```

> **Astuce :** Laisser `TURNSTILE_SITE_KEY` et `RESEND_API_KEY` vides affiche le code OTP à 6 chiffres dans les logs `api`. Vous pouvez vous connecter sans domaine externe ni serveur SMTP.

### 2. Démarrer les 5 Conteneurs

```bash
docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost up -d --build
```

Patientez ~20–40 secondes le temps des migrations et vérifications de santé, puis ouvrez :

👉 **[http://localhost:8080](http://localhost:8080)**

1. Cliquez sur **Sign In**, saisissez n'importe quelle adresse e-mail et récupérez le code OTP à 6 chiffres via `docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost logs api --tail 30`.
2. L’auto-hébergement n’a ni solde ni paywall. Vous utilisez vos propres clés de fournisseur et les fournisseurs vous facturent directement.
3. Ouvrez **Menu Profil → Settings → API Keys (BYOK)** pour enregistrer vos clés chiffrées en AES-256-GCM.

---

## Développement Monorepo Local

Pour contribuer hors conteneurs (**Node 24** et **pnpm 12.5.1** requis) :

```bash
corepack enable
corepack pnpm@12.5.1 install
pnpm docker:up          # Démarrer PostgreSQL local
pnpm dev:api            # Démarrer l'API Hono
pnpm dev:web            # Démarrer l'application React Router
pnpm dev:worker         # Démarrer le worker de génération local
```

---

## Fournisseurs Supportés

| Catégorie | Fournisseurs | Notes |
| :--- | :--- | :--- |
| **Agent Design & Flow AI (LLM)** | **OpenAI-Compatible** (`OPENAI_API_KEY` : DeepSeek `https://api.deepseek.com` / `deepseek-chat`, OpenAI `gpt-4o`, OpenRouter, Ollama) **ou** **Anthropic-Compatible** (`ANTHROPIC_API_KEY` : Claude `claude-sonnet-4-6`, MiniMax `MiniMax-M3`) | Choisissez l'un des deux protocoles ; les URLs personnalisées sont validées contre le SSRF (IP privées bloquées) |
| **Génération Image & Vidéo** | **APIMart** **ou** **fal.ai** *(APIMart prioritaire si les deux sont configurés)* | Texte→image, édition, décomposition en calques, agrandissement, détourage, image/texte→vidéo, audio |
| **Stockage Objet** | **RustFS 1.0.7** *(inclus par défaut dans Docker)*, AWS S3, Cloudflare R2 | Tout bucket compatible S3 via `S3_ENDPOINT` et `S3_PRESIGN_ENDPOINT` |

---

## Licences et Usage Entreprise

Berryon propose une double licence :

- **Licence Open Source ([`LICENSE`](../../LICENSE))** : Publiée sous **`AGPL-3.0-only`**. Vous êtes libre d'exécuter, étudier, modifier et auto-héberger Berryon, sous réserve de publier sous AGPL-3.0 toute modification accessible en réseau.
- **Licence Commerciale ([`COMMERCIAL-LICENSE.md`](../../COMMERCIAL-LICENSE.md))** : Délivrée par **DUMBOTECH LTD** pour les organisations souhaitant créer des forks propriétaires, des intégrations OEM ou des déploiements internes fermés sans copyleft AGPL-3.0. Contact : **`enterprise@berryon.ai`** ou [`https://berryon.ai/enterprise`](https://berryon.ai/enterprise).
- **Accord de Contribution ([`CLA.md`](../../CLA.md))** : Toute contribution externe nécessite l'acceptation du CLA afin de préserver la pérennité du modèle à double licence.

---

<p align="center">
  <sub>* Lovart et Libtv sont des marques déposées de leurs propriétaires respectifs. Berryon est un projet open source indépendant et n'est ni affilié, ni sponsorisé, ni approuvé par eux.</sub>
</p>
