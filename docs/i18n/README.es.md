<div align="center">

# Berryon

### Alternativa de Código Abierto y Autoalojable a Lovart + Libtv*

**Espacio de Trabajo Creativo con IA de Doble Lienzo: Lienzo Infinito con Agente de Diseño + Flujo Visual de Nodos y Storyboard — con BYOK y Soberanía Total de Datos**

[English](../../README.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | [한국어](README.ko.md) | **Español** | [Français](README.fr.md) | [Deutsch](README.de.md)

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL--3.0--only-blue.svg)](../../LICENSE)
[![Commercial License](https://img.shields.io/badge/Enterprise-Commercial_License-black.svg)](../../COMMERCIAL-LICENSE.md)
[![Docker Self-Host](https://img.shields.io/badge/Self--Host-Docker_Compose-2496ED.svg)](#inicio-rápido-autoalojamiento-con-docker-compose-3-minutos)

[Sitio Web](https://berryon.ai) · [Precios Transparentes](https://berryon.ai/compare-pricing) · [Empresas](https://berryon.ai/enterprise) · [Inicio Rápido](#inicio-rápido-autoalojamiento-con-docker-compose-3-minutos)

</div>

---

## ¿Por qué Berryon?

Hoy en día, la mayoría de los equipos creativos de IA se ven obligados a alternar entre dos plataformas SaaS cerradas e inconexas: un **lienzo de diseño con agente de IA** (como Lovart) para conceptualización visual y un **flujo de nodos y storyboard** (como Libtv) para producción audiovisual repetible, pagando cuotas mensuales por usuario y cediendo la propiedad de sus activos.

**Berryon unifica ambos paradigmas en un único espacio de trabajo de código abierto** que puedes desplegar en 3 minutos con Docker Compose en tu propia infraestructura, usando tus propias claves API (BYOK) con **0% de margen de plataforma**.

| Capacidad | SaaS Cerrados (Lovart / Libtv) | **Berryon Open Source** |
| :--- | :--- | :--- |
| **Lienzo Infinito con Agente de Diseño** | Producto cerrado independiente | **Incluido** (`/canvas/:id` — tldraw + Agente de Diseño IA, Brand Kits, Moodboards, Skill Packs) |
| **Node Flow y Storyboard** | Suscripción aparte | **Incluido** (`/flows/:id` — DAG visual + planificador Flow Agent, Storyboard, Cola por lotes, Línea de tiempo) |
| **Despliegue y Soberanía de Datos** | Solo nube del proveedor | **Autoalojamiento con Docker Compose** (PostgreSQL + almacenamiento compatible con S3 RustFS) |
| **Claves API y Facturación** | Cuotas por puesto + créditos que caducan | **BYOK ($0 comisión)** o nube PAYG (`1 crédito = $0.01 USD`, sin caducidad) |
| **Código Fuente y Extensibilidad** | Código cerrado | **AGPL-3.0-only** + Licencias Comerciales para forks propietarios |

---

## Recorrido en Vivo (Edición Docker Autoalojada)

> Todas las capturas siguientes fueron tomadas directamente de un despliegue local de código abierto con **5 contenedores Docker Compose** (`http://localhost:8080`).

### 1. Lienzo Infinito con Agente de Diseño *(Alternativa a Lovart)*

Conversa de forma natural con el Agente de Diseño usando **Skill Packs**, **Brand Kits**, **Moodboards** y referencias `@` dentro del lienzo. El Agente planifica encuadres, invoca modelos de imagen o video, guarda los resultados en tu bucket local **RustFS / S3** y los coloca directamente en el lienzo infinito **tldraw**.

![Lienzo Infinito con Agente de Diseño ejecutándose en Docker local](../assets/oss/infinite-design-canvas.png)

### 2. Node Flow Visual y Flow Agent *(Alternativa a Libtv)*

Describe un brief publicitario multicámara en lenguaje natural y deja que **Flow Agent** construya un grafo ejecutable (`Brief Creativo -> Nodos de Imagen Keyframe -> Nodos de Video -> Nodo de Locución Audio`) junto con **Storyboard**, **Herramientas de Consistencia**, **Cola por Lotes** y **Línea de Tiempo**.

![Node Flow Visual y Flow Agent en Docker local](../assets/oss/node-flow-agent.png)

### 3. BYOK (Trae Tu Propia Clave) y Visibilidad de Almacenamiento

Guarda tus claves personales en 4 tarjetas limpias — **OpenAI-Compatible** (OpenAI, DeepSeek, OpenRouter, Ollama), **Anthropic-Compatible** (Claude, MiniMax), **APIMart** y **fal.ai** — cifradas en reposo con **AES-256-GCM** desde Ajustes. Las claves BYOK por usuario anulan la configuración predeterminada de `.env.selfhost`, mientras los indicadores confirman **Self-Host Mode** y **S3 / RustFS**.

![Ajustes BYOK de Autoalojamiento en Docker local](../assets/oss/selfhost-byok-settings.png)

### 4. Transparencia Total de Precios

Compara los precios base de los proveedores originales frente a Berryon Cloud PAYG (`1 crédito = $0.01 USD + 5.5% + $0.40/recarga`, sin caducidad) — o autoalójalo con Docker + BYOK pagando **$0.00 de tarifa de plataforma** (entre **3.6x y 8.4x menos** en Nano Banana 2 y Pro frente a planes anuales públicos).

![Precios Transparentes en Docker local](../assets/oss/transparent-pricing.png)

---

## Arquitectura

Berryon está construido como un monorepo TypeScript con **pnpm workspaces** y **Turborepo**. La pila Docker autoalojada ejecuta **5 servicios** tras Caddy en `:8080`:

```text
Navegador (:8080)
   │
   ▼
┌──────────────────────────────┐
│  web (React 19 + Caddy)      │  ── SPA/SSR estático + proxy inverso (/api/*, /media/*)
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
   Trabajos, créditos, BYOK  Sondeo APIMart / fal.ai y medios
```

| Paquete / App | Responsabilidad |
| :--- | :--- |
| `apps/web` | Interfaz React 19 + React Router v8, Lienzo Infinito tldraw, Node Flow y Storyboard, Ajustes BYOK |
| `apps/api` | API REST/SSE en Hono, Drizzle ORM, Better Auth, almacén BYOK AES-256-GCM, planificadores Agent y Flow |
| `apps/worker` | Consumidor local de trabajos de generación y escritura directa de medios en RustFS / S3 |
| `packages/shared` | Esquemas Zod compartidos, matemáticas de créditos y precios, catálogos de capacidades de modelos |
| `packages/generation-core` | Contratos unificados de generación y liquidación para APIMart y fal.ai |

---

## Inicio Rápido: Autoalojamiento con Docker Compose (3 Minutos)

### Requisitos Previos

- **Docker Engine** y **Docker Compose v2** (`docker compose version`)
- **Configuración mínima de 1 clave multimedia + 1 clave LLM**:
  - **Medios (elige una)**: `APIMART_API_KEY` *(recomendada)* **O** `FAL_KEY` (si configuras ambas, Berryon prioriza APIMart)
  - **Agent y Flow LLM (elige uno)**: **OpenAI-Compatible** (`OPENAI_API_KEY` + `OPENAI_BASE_URL` + `OPENAI_MODEL` — DeepSeek, OpenAI, OpenRouter, Ollama) **O** **Anthropic-Compatible** (`ANTHROPIC_API_KEY` + `ANTHROPIC_BASE_URL` + `ANTHROPIC_MODEL` — Claude, MiniMax)

### 1. Clonar y Configurar Variables de Entorno

```bash
git clone https://github.com/Berryon/berryon.git
cd berryon
cp .env.selfhost.example .env.selfhost
```

Edita `.env.selfhost` y establece tus secretos obligatorios y tu configuración mínima de medios + LLM:

Genere una contraseña hexadecimal aleatoria con `openssl rand -hex 32`. Use el mismo resultado para `POSTGRES_PASSWORD` y como contraseña en `DATABASE_URL`.

```bash
# Secretos obligatorios de seguridad y almacenamiento
POSTGRES_PASSWORD=change-me-strong-password
DATABASE_URL=postgresql://berryon:change-me-strong-password@postgres:5432/berryon
BETTER_AUTH_SECRET=$(openssl rand -hex 32)
BYOK_ENCRYPTION_KEY=$(openssl rand -hex 32)
S3_ACCESS_KEY_ID=berryon-s3-admin
S3_SECRET_ACCESS_KEY=change-me-strong-s3-secret

# Paso 1: Generación de Medios (ELIGE UNA — si configuras ambas, APIMart tiene prioridad)
APIMART_API_KEY=sk-...
# O usar fal.ai:
# FAL_KEY=...

# Paso 2: Agent y Flow LLM (ELIGE UNO de los dos protocolos)
# Opción 1: OpenAI-Compatible (ejemplo listo con DeepSeek; también sirve con OpenAI / OpenRouter / Ollama)
OPENAI_API_KEY=sk-...
OPENAI_BASE_URL=https://api.deepseek.com
OPENAI_MODEL=deepseek-chat
# Opción 2: Anthropic-Compatible (Claude / MiniMax)
# ANTHROPIC_API_KEY=sk-ant-...
# ANTHROPIC_BASE_URL=https://api.anthropic.com
# ANTHROPIC_MODEL=claude-sonnet-4-6
```

> **Consejo:** Dejar `TURNSTILE_SITE_KEY` y `RESEND_API_KEY` en blanco habilita el registro del código OTP de 6 dígitos directamente en los logs del contenedor `api`, permitiéndote iniciar sesión sin dominio ni servidor de correo externo.

### 2. Iniciar los 5 Contenedores

```bash
docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost up -d --build
```

Espera ~20–40 segundos para migraciones y verificaciones de estado, y abre:

👉 **[http://localhost:8080](http://localhost:8080)**

1. Haz clic en **Sign In**, introduce cualquier correo y lee tu código OTP de 6 dígitos en `docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost logs api --tail 30`.
2. Las cuentas autoalojadas reciben automáticamente **10,000 créditos permanentes locales** sin bloqueos de pago de Stripe.
3. Abre **Menú de Perfil → Settings → API Keys (BYOK)** en cualquier momento para agregar claves individuales cifradas con AES-256-GCM.

---

## Desarrollo Local en Monorepo

Para contribuir o desarrollar fuera de contenedores (requiere **Node 24** y **pnpm 12.5.1**):

```bash
corepack enable
corepack pnpm@12.5.1 install
pnpm docker:up          # Inicia PostgreSQL local
pnpm dev:api            # Inicia API Hono
pnpm dev:web            # Inicia app React Router
pnpm dev:worker         # Inicia worker de generación local
```

---

## Proveedores Compatibles

| Categoría | Proveedores | Notas |
| :--- | :--- | :--- |
| **Agente de Diseño y Flow AI (LLM)** | **OpenAI-Compatible** (`OPENAI_API_KEY`: DeepSeek `https://api.deepseek.com` / `deepseek-chat`, OpenAI `gpt-4o`, OpenRouter, Ollama) **o** **Anthropic-Compatible** (`ANTHROPIC_API_KEY`: Claude `claude-sonnet-4-6`, MiniMax `MiniMax-M3`) | Elige cualquiera de los dos protocolos; las URLs base personalizadas se validan contra SSRF e IPs privadas |
| **Generación de Imagen y Video** | **APIMart** **o** **fal.ai** *(APIMart tiene prioridad cuando ambas están configuradas)* | Texto a imagen, edición, descomposición en capas, escalado, recorte de fondo, imagen/texto a video y audio |
| **Almacenamiento de Objetos** | **RustFS 1.0.7** *(predeterminado en Docker)*, AWS S3, Cloudflare R2 | Cualquier bucket compatible con S3 mediante `S3_ENDPOINT` y `S3_PRESIGN_ENDPOINT` |

---

## Licenciamiento y Uso Empresarial

Berryon utiliza doble licencia:

- **Licencia Open Source ([`LICENSE`](../../LICENSE))**: Bajo **`AGPL-3.0-only`**. Puedes ejecutar, estudiar, modificar y autoalojar Berryon libremente, compartiendo bajo AGPL-3.0 cualquier modificación expuesta por red.
- **Licencia Comercial ([`COMMERCIAL-LICENSE.md`](../../COMMERCIAL-LICENSE.md))**: Gestionada por **DUMBOTECH LTD** para organizaciones que requieran forks propietarios, integración OEM o despliegues cerrados sin copyleft AGPL-3.0. Contacto: **`enterprise@berryon.ai`** o [`https://berryon.ai/enterprise`](https://berryon.ai/enterprise).
- **Acuerdo de Colaboración ([`CLA.md`](../../CLA.md))**: Toda contribución externa requiere aceptar el CLA para sostener el modelo de doble licencia.

---

<p align="center">
  <sub>* Lovart y Libtv son marcas registradas de sus respectivos propietarios. Berryon es un proyecto independiente de código abierto y no está afiliado ni respaldado por ellos.</sub>
</p>
