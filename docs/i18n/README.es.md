<h1 align="center"><img src="../../apps/web/public/web-app-manifest-192x192.png" width="42" height="42" alt="" /> Berryon</h1>

<div align="center">

**Una alternativa de código abierto a Lovart + TapNow**

Diseña la identidad visual de una marca en un lienzo infinito. Crea cortos y series plano a plano en el lienzo de vídeo.

**[Probar Berryon Cloud](https://berryon.ai/)**　·　**[Ejecutar en local con Docker](#ejecutar-en-local-con-docker)**　·　[Ver el corto de 5 segundos](https://berryon.ai/home-v2/studio/ball.mp4)

<a href="https://berryon.ai/#design"><img src="../assets/oss/mono-silver.webp" width="49%" alt="MONO · Colección Silver" /></a>
<a href="https://berryon.ai/home-v2/studio/ball.mp4"><img src="../assets/oss/summer-swing.webp" width="49%" alt="Summer Swing" /></a>

[English](../../README.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | [한국어](README.ko.md) | **Español** | [Français](README.fr.md) | [Deutsch](README.de.md)

</div>

## Qué puedes crear

### Lienzo de diseño · De una foto de producto a una campaña

**MONO · Colección Silver**　[Ver la campaña ↗](https://berryon.ai/#design)

Empieza con una foto de los auriculares. Pide al **agente de diseño** tres propuestas de iluminación y compáralas en el lienzo. Ajusta el brillo del metal y reúne la foto principal, los retratos y los detalles en una lámina para el cliente.

![Fotos de producto, retratos y detalles de los auriculares MONO en el lienzo de diseño](../assets/oss/design-canvas.webp)

### Lienzo de vídeo (beta) · Del guion gráfico al cortometraje

**Summer Swing**　▶ [Ver el corto de 5 segundos](https://berryon.ai/home-v2/studio/ball.mp4) · [Crea tu primer vídeo](../node-flow/quickstart.md)

Mantén la mirada del bateador en primer plano durante **1,25 segundos**. Pasa a un plano general de **3,75 segundos** para el bateo. Conecta los nodos de texto, imagen y vídeo, comprueba el orden en el guion gráfico y ajusta los cortes en la línea de tiempo. Añade subtítulos o voz en off y exporta un MP4 desde el navegador.

![Nodos y línea de tiempo con los dos planos de Summer Swing](../assets/oss/video-canvas.webp)

## Primeros pasos

### Usar Berryon Cloud

Empieza en el navegador con 1 USD de saldo, sin suscripción ni claves de API propias. Verás el precio antes de generar. Del saldo prepago se descuentan la tarifa de la API del proveedor y una comisión de plataforma del 20 %. [Probar Berryon Cloud](https://berryon.ai/) · [Ver precios](https://berryon.ai/compare-pricing)

### Ejecutar en local con Docker

[![Docker Self-Host](https://img.shields.io/badge/Self--Host-Docker_Compose-2496ED.svg)](../self-hosting.md)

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
<summary>fal.ai (<code>FAL_KEY</code>) · 19 modelos de imagen y 16 de vídeo</summary>

- **Imágenes** — Nano Banana 2, 2.1, 3, Pro · GPT Image 2, 2.5 Flare, 2.5 Sunburst, 2.6 Flare, 2.6 Sunburst · Seedream 4.5, 5 Lite, 5 Pro, 5.5 · FLUX.2 Pro, FLUX.3 Image, FLUX.3 Image Klein · Kling Image 4.0, Kling Image 4.0 Long Image · Ideogram 4.5
- **Vídeos** — Veo 3.1, 3.1 Fast · Kling 3.0 Pro, 4.5 Preview · Seedance 1.5 Pro, 2.0, 2.0 Fast, 2.5, 2.5 Flash · MiniMax H3 · Grok Imagine Video 1.5 · Happy Horse · MAGI-2 · HappyWan, HappyWan Prime · Meta Muse Video 2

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

Inicia Docker con Compose v2.20 o posterior (también sirve OrbStack). Usa Node.js 24 y pnpm 12.5.1 y ejecuta estos comandos desde la raíz del repositorio.

```sh
corepack enable
corepack pnpm@12.5.1 install
pnpm dev
```

`pnpm dev` copia los archivos de entorno de ejemplo de la [API](../../apps/api/.env.example) y la [web](../../apps/web/.env.example) si hace falta, inicia PostgreSQL y el almacenamiento de objetos RustFS en Docker cuando no estén disponibles, aplica las migraciones de la base de datos y ejecuta juntos la API, la aplicación web y el worker de generación. Los archivos de ejemplo inician sesión como un Dev User local y configuran el almacenamiento multimedia local, así que la subida de imágenes y la visualización de medios funcionan sin configuración manual. Abre la URL web que Portless muestra en la terminal.

## Licencia

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL--3.0--only-blue.svg)](../../LICENSE)
[![Commercial License](https://img.shields.io/badge/Enterprise-Commercial_License-black.svg)](../../COMMERCIAL-LICENSE.md)

Berryon se distribuye bajo la licencia [AGPL-3.0-only](../../LICENSE) o con una [licencia comercial](../../COMMERCIAL-LICENSE.md) de [DUMBOTECH LTD](https://berryon.ai/enterprise). Para consultas sobre licencias comerciales, escribe a `enterprise@berryon.ai`. Las contribuciones externas requieren aceptar el [CLA](../../CLA.md).

<sub>Berryon es un proyecto independiente sin afiliación con Lovart ni TapNow.</sub>
