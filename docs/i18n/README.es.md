<div align="center">

<img src="../../apps/web/public/web-app-manifest-192x192.png" width="72" height="72" alt="" />

# Berryon

**Diseño gráfico y producción de vídeo con IA en un solo espacio**

Berryon es una alternativa de código abierto a Lovart + TapNow. Diseña un cartel en un lienzo infinito o conecta modelos de IA para crear un cortometraje plano a plano.

[Probar Berryon Cloud](https://berryon.ai) · [Ejecutar en local con Docker](#ejecutar-en-local-con-docker)

[English](../../README.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | [한국어](README.ko.md) | **Español** | [Français](README.fr.md) | [Deutsch](README.de.md)

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL--3.0--only-blue.svg)](../../LICENSE)
[![Commercial License](https://img.shields.io/badge/Enterprise-Commercial_License-black.svg)](../../COMMERCIAL-LICENSE.md)
[![Docker Self-Host](https://img.shields.io/badge/Self--Host-Docker_Compose-2496ED.svg)](../self-hosting.md)

</div>

## Qué puedes crear

### Lienzo de diseño

Combina fotos, tipografías y elementos de tu marca en un lienzo infinito para diseñar un cartel de producto. Dale al agente de diseño una imagen de referencia o un tablero de inspiración y compara las propuestas una al lado de otra.

![Diseños de producto y referencias en el lienzo de diseño](../assets/oss/infinite-design-canvas.png)

### Lienzo de vídeo (beta)

Conecta un nodo de texto a uno de imagen para crear un fotograma clave y úsalo para generar un plano. Ordena los planos en el guion gráfico, añade subtítulos y voz en off en la línea de tiempo y exporta el cortometraje desde el navegador. [Crea tu primer vídeo](../node-flow/quickstart.md)

![Nodos conectados y línea de tiempo del cortometraje en el lienzo de vídeo](../assets/oss/node-flow-beta.png)

## Primeros pasos

### Usar Berryon Cloud

[Inicia sesión en Berryon Cloud](https://berryon.ai) para empezar sin instalar nada ni aportar claves de API. Por cada generación se descuenta de tu saldo de prepago el precio del proveedor más una comisión del 20 % por el uso de la plataforma. [Ver precios](https://berryon.ai/compare-pricing)

### Ejecutar en local con Docker

Puedes editar en ambos lienzos y exportar tu trabajo sin GPU ni claves de API.

#### 1. Inicia Berryon

Instala Git, un intérprete de comandos POSIX (`sh`) y Docker con Compose v2.20 o posterior. Inicia Docker y ejecuta estos comandos.

```sh
git clone https://github.com/Berryon/berryon.git
cd berryon
sh scripts/setup-selfhost.sh
```

El script genera las credenciales locales en `.env.selfhost` e inicia la aplicación. No compartas este archivo.

#### 2. Inicia sesión y abre un ejemplo

Abre [localhost:8080](http://localhost:8080), introduce tu correo electrónico y solicita un código de acceso. Busca el código de seis dígitos en los registros de la API local. No compartas los registros.

```sh
docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost logs --tail 60 api
```

Una vez iniciada la sesión, [elige uno de los cuatro proyectos de ejemplo](http://localhost:8080/examples/). Cada proyecto se abre como una copia editable. Prueba a cambiar el título del cartel de café **Marea** o a editar un subtítulo de **Orbit** y exportar el cortometraje.

#### 3. Activa la generación con IA (opcional)

Añade las claves que necesites a `.env.selfhost` y vuelve a ejecutar `sh scripts/setup-selfhost.sh`. Con una sola clave puedes generar imágenes y vídeos. Si también quieres usar el agente de diseño o redactar con IA en los nodos de texto, añade una clave para un modelo de lenguaje.

| Función | Elige una clave por fila |
| --- | --- |
| Generación de imágenes y vídeos | `FAL_KEY` o `APIMART_API_KEY` |
| Agente de diseño y redacción con IA | `OPENAI_API_KEY` o `ANTHROPIC_API_KEY` |

<details>
<summary>fal.ai (<code>FAL_KEY</code>) · 19 modelos de imagen y 15 de vídeo</summary>

- **Imágenes** — Nano Banana 2, 2.1, 3, Pro · GPT Image 2, 2.5 Flare, 2.5 Sunburst, 2.6 Flare, 2.6 Sunburst · Seedream 4.5, 5 Lite, 5 Pro, 5.5 · FLUX.2 Pro, FLUX.3 Image, FLUX.3 Image Klein · Kling Image 4.0, Kling Image 4.0 Long Image · Ideogram 4.5
- **Vídeos** — Veo 3.1, 3.1 Fast · Kling 3.0 Pro, 4.5 Preview · Seedance 1.5 Pro, 2.0, 2.0 Fast, 2.5, 2.5 Flash · MiniMax H3 · Grok Imagine Video 1.5 · Happy Horse · MAGI-2 · HappyWan, HappyWan Prime

</details>

<details>
<summary>APIMart (<code>APIMART_API_KEY</code>) · 22 modelos de imagen y 15 de vídeo</summary>

- **Imágenes** — Nano Banana 2, 2.1, 3, Pro · GPT Image 2, 2.5 Flare, 2.5 Sunburst, 2.6 Flare, 2.6 Sunburst · Seedream 4.5, 5 Lite, 5 Pro, 5.5 · FLUX.2 Pro, FLUX.3 Image, FLUX.3 Image Klein · Kling Image 4.0, Kling Image 4.0 Long Image · Midjourney v7, v8.1, v8.2 · GPT Image 1.5
- **Vídeos** — Veo 3.1, 3.1 Fast · Kling 3.0 Pro, 4.5 Preview · Seedance 1.5 Pro, 2.0, 2.0 Fast, 2.5, 2.5 Flash · MiniMax H3 · Grok Imagine Video 1.5 · Happy Horse · MAGI-2 · HappyWan, HappyWan Prime

</details>

La instalación con Docker guarda los proyectos en PostgreSQL y los archivos multimedia en RustFS. Al generar contenido, el proveedor recibe las instrucciones y las referencias necesarias para esa solicitud. Pagas directamente al proveedor y Berryon no cobra comisión.

[Guía de autoalojamiento](../self-hosting.md) · [Ejemplos de configuración de claves](../self-hosting.md#provider-keys) · [Entradas admitidas por cada modelo](../self-hosting.md#media-model-coverage)

## Desarrollo

### Estructura del repositorio

| Directorio | Función |
| --- | --- |
| `apps/web` | Aplicación React con los lienzos de diseño y vídeo |
| `apps/api` | API de Hono para la autenticación, los proyectos y las solicitudes de generación |
| `apps/worker` | Procesa las tareas de generación y guarda los archivos multimedia resultantes |
| `packages/shared` | Esquemas compartidos, capacidades de los modelos y precios |
| `packages/generation-core` | Solicitudes a proveedores y cálculo de los importes finales |

### Iniciar el entorno de desarrollo

Usa Node.js 24 y pnpm 12.5.1. Configura los archivos de entorno a partir de los ejemplos de la [API](../../apps/api/.env.example) y la [web](../../apps/web/.env.example). Ejecuta estos comandos desde la raíz del repositorio.

```sh
corepack enable
corepack pnpm@12.5.1 install
docker compose -f docker-compose.yml up -d --wait db
pnpm db:migrate
```

Ejecuta `pnpm dev:api`, `pnpm dev:web` y `pnpm dev:worker` en terminales independientes.

## Licencia

Berryon se distribuye bajo la licencia [AGPL-3.0-only](../../LICENSE) o con una [licencia comercial](../../COMMERCIAL-LICENSE.md) de [DUMBOTECH LTD](https://berryon.ai/enterprise). Para consultas sobre licencias comerciales, escribe a `enterprise@berryon.ai`. Las contribuciones externas requieren aceptar el [CLA](../../CLA.md).

<sub>Berryon es un proyecto independiente sin afiliación con Lovart ni TapNow.</sub>
