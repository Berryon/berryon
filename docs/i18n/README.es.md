<div align="center">

# Berryon

### Una alternativa de código abierto a Lovart + TapNow

Diseña en un lienzo infinito y crea un cortometraje plano a plano conectando nodos de texto, imagen, vídeo y audio.

[English](../../README.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | [한국어](README.ko.md) | **Español** | [Français](README.fr.md) | [Deutsch](README.de.md)

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL--3.0--only-blue.svg)](../../LICENSE)
[![Commercial License](https://img.shields.io/badge/Enterprise-Commercial_License-black.svg)](../../COMMERCIAL-LICENSE.md)
[![Docker Self-Host](https://img.shields.io/badge/Self--Host-Docker_Compose-2496ED.svg)](../self-hosting.md)

[Probar Berryon Cloud](https://berryon.ai) · [Alojar con Docker](../self-hosting.md) · [Primer vídeo](../node-flow/quickstart.md) · [Precios Transparentes](https://berryon.ai/compare-pricing)

</div>

## Editor de vídeo (beta)

Cualquier persona que haya iniciado sesión puede abrir el editor desde **New → Video**. Conecta un nodo de texto a uno de imagen para preparar un fotograma clave. Luego conecta la imagen a un nodo de vídeo. Revisa los planos en el guion gráfico, ajusta la voz en off y los subtítulos en la línea de tiempo y exporta el vídeo desde el navegador.

Puedes editar y conectar nodos sin una clave de modelo. En esta beta, el flujo se construye a mano. **Flow Agent está desactivado.** Solo los administradores pueden publicar y gestionar las plantillas oficiales.

![Nodos conectados y panel de montaje en el editor de vídeo de Berryon](../assets/oss/node-flow-beta.png)

## Ejecutar en local con Docker

Instala Git, un intérprete de comandos POSIX (`sh`) y Docker con Compose v2.20 o posterior. Inicia Docker y ejecuta estos comandos en una terminal.

```sh
git clone https://github.com/Berryon/berryon.git
cd berryon
sh scripts/setup-selfhost.sh
```

El script crea `.env.selfhost` con secretos aleatorios e inicia los servicios. Conserva la configuración existente. Mantén este archivo en privado e inclúyelo en tus copias de seguridad. La primera compilación puede tardar porque descarga imágenes y dependencias.

Abre [localhost:8080](http://localhost:8080), introduce tu correo y solicita un código de acceso. Con la configuración local predeterminada, encontrarás el código de seis dígitos en los registros de la API. Mantén esos registros en privado.

```sh
docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost logs --tail 60 api
```

Tras iniciar sesión, abre los [ejemplos locales](http://localhost:8080/examples/). Elige uno de los cuatro proyectos de ejemplo para crear una copia editable del original en tu espacio de trabajo. No necesitas una clave de API.

Para empezar desde cero, selecciona **New → Video**, añade un nodo de texto y escribe una frase. Cuando veas **Saved**, vuelve a abrir el proyecto desde **Video → My videos**.

### ¿Cuántas claves de API necesito?

La edición y la exportación locales no requieren claves. Para usar la IA, edita `.env.selfhost` y vuelve a ejecutar `sh scripts/setup-selfhost.sh`. El proveedor cobra por la generación.

- **Imágenes y vídeos** — Una sola clave basta para ambos. Configura `FAL_KEY` o `APIMART_API_KEY` y consulta las [entradas admitidas y los límites](../self-hosting.md#media-model-coverage).
- **Agente de diseño y escritura con IA en nodos de texto** — Añade `OPENAI_API_KEY` o `ANTHROPIC_API_KEY`. La configuración inicial incluye las URL oficiales y los modelos predeterminados. Para un servicio compatible, indica su clave, URL y modelo.

<details>
<summary>fal.ai (<code>FAL_KEY</code>) · 19 modelos de imagen y 15 de vídeo</summary>

- **Imágenes** — Nano Banana 2, 2.1, 3, Pro · GPT Image 2, 2.5 Flare, 2.5 Sunburst, 2.6 Flare, 2.6 Sunburst · Seedream 4.5, 5 Lite, 5 Pro, 5.5 · FLUX.2 Pro, FLUX.3 Image, FLUX.3 Image Klein · Kling Image 4.0, Kling Image 4.0 Long Image · Ideogram 4.5
- **Vídeos** — Veo 3.1, 3.1 Fast · Kling 3.0 Pro, 4.5 Preview · Seedance 1.5 Pro, 2.0, 2.0 Fast, 2.5, 2.5 Flash · MiniMax H3 · Grok Imagine Video 1.5 · Happy Horse · MAGI-2 · HappyWan, HappyWan Prime

</details>

<details>
<summary>APIMart (<code>APIMART_API_KEY</code>) · 22 modelos de imagen y 15 de vídeo</summary>

- **Imágenes** — Nano Banana 2, 2.1, 3, Pro · GPT Image 2, 2.5 Flare, 2.5 Sunburst, 2.6 Flare, 2.6 Sunburst · Seedream 4.5, 5 Lite, 5 Pro, 5.5 · FLUX.2 Pro, FLUX.3 Image, FLUX.3 Image Klein · Kling Image 4.0, Kling Image 4.0 Long Image · Midjourney v7, v8.1, v8.2 · GPT Image 1.5
- **Vídeos** — Veo 3.1, 3.1 Fast · Kling 3.0 Pro, 4.5 Preview · Seedance 1.5 Pro, 2.0, 2.0 Fast, 2.5, 2.5 Flash · MiniMax H3 · Grok Imagine Video 1.5 · Happy Horse · MAGI-2 · HappyWan, HappyWan Prime

Comprueba si tu cuenta tiene acceso a las API anteriores de GPT Image 1.5 y Seedance 1.5 Pro.

</details>

[Cuatro combinaciones, ejemplos y notas de actualización](../self-hosting.md#provider-keys)

<details>
<summary>Configurar antes de iniciar</summary>

En lugar de ejecutar la instalación completa, ejecuta estos comandos en la raíz del repositorio. Puedes editar `.env.selfhost` entre ambos pasos. El primer comando genera los secretos. Para establecerlos manualmente, ejecuta `openssl rand -hex 32` en la terminal una vez por cada secreto y pega solo el resultado en el archivo. Usa la misma contraseña en `POSTGRES_PASSWORD` y `DATABASE_URL`.

```sh
sh scripts/setup-selfhost.sh --init-only
```

```sh
sh scripts/setup-selfhost.sh
```

</details>

## Diseño

Organiza referencias, recursos de marca y composiciones en un lienzo infinito. Tras configurar un modelo, pide al agente de diseño que genere variantes a partir de un kit de marca, un tablero de inspiración o una referencia del lienzo.

![Lienzo de diseño de Berryon](../assets/oss/infinite-design-canvas.png)

## Modelos, costes y datos

**Autoalojamiento (BYOK)** — Añade tus propias claves en **Settings → API Keys (BYOK)**. Pagas directamente al proveedor y asumes los costes de tu infraestructura. Berryon no cobra comisión de plataforma.

**Berryon Cloud** — Se descuenta del saldo de prepago el precio del proveedor más un **20 %** de comisión de plataforma. Revisa la estimación antes de ejecutar un lote. Si detienes la cola, las tareas ya enviadas aún pueden generar cargos.

**Datos** — Por defecto, Docker almacena los proyectos en PostgreSQL y los archivos multimedia en RustFS. Si usas un modelo externo, su proveedor recibe las instrucciones y referencias multimedia necesarias para la solicitud.

**Exportación** — Para exportar en MP4 recomendamos Chrome o Edge de escritorio. Si el navegador carece del soporte necesario para H.264 o AAC, el vídeo puede exportarse en WebM.

![Configuración de proveedores en la versión autoalojada](../assets/oss/selfhost-byok-settings.png)

## Arquitectura

Docker ejecuta cinco servicios. Caddy sirve la aplicación web y reenvía las solicitudes de la API y los archivos multimedia. La API y el proceso en segundo plano comparten PostgreSQL y almacenamiento compatible con S3.

| Paquete / App | Responsabilidad |
| :--- | :--- |
| `apps/web` | Interfaz React 19 + React Router v8, Lienzo Infinito tldraw, Node Flow y Storyboard, Ajustes BYOK |
| `apps/api` | Hono REST/SSE API, Drizzle ORM, Better Auth, AES-256-GCM (BYOK) |
| `apps/worker` | Consumidor local de trabajos de generación y escritura directa de medios en RustFS / S3 |
| `packages/shared` | Esquemas Zod compartidos, matemáticas de saldo y precios, catálogos de capacidades de modelos |
| `packages/generation-core` | Contratos unificados de generación y liquidación para APIMart y fal.ai |

## Desarrollo Local en Monorepo

Node.js 24 · pnpm 12.5.1

Para el desarrollo local, configura los archivos de entorno de la [API](../../apps/api/.env.example) y la [web](../../apps/web/.env.example). Ejecuta los tres procesos de desarrollo en terminales distintas.

```bash
corepack enable
corepack pnpm@12.5.1 install
pnpm docker:up          # Inicia PostgreSQL local
pnpm db:migrate
pnpm dev:api            # Inicia API Hono
pnpm dev:web            # Inicia app React Router
pnpm dev:worker         # Inicia worker de generación local
```

## Licenciamiento y Uso Empresarial

Berryon se distribuye bajo [AGPL-3.0-only](../../LICENSE) o con una [licencia comercial](../../COMMERCIAL-LICENSE.md) de [DUMBOTECH LTD](https://berryon.ai/enterprise). Para consultas comerciales, escribe a `enterprise@berryon.ai`. Las contribuciones externas requieren aceptar el [CLA](../../CLA.md).

<sub>Berryon es un proyecto independiente sin afiliación con Lovart ni TapNow.</sub>
