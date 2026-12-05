#!/usr/bin/env npx tsx
/**
 * Validate repository-side domain cutover configuration before deployment.
 */

import fs from "node:fs";
import path from "node:path";

interface ZeaburService {
  build_command?: string;
  name: string;
  output_directory?: string;
  root_directory?: string;
  start_command?: string;
  type: string;
  watch_paths?: string[];
}

interface ZeaburConfig {
  services?: ZeaburService[];
}

interface ZbpackConfig {
  app_dir?: string;
  build_command?: string;
  output_dir?: string;
  start_command?: string;
  watch_paths?: string[];
}

interface RootPackage {
  engines?: { pnpm?: string };
  packageManager?: string;
}

const root = process.cwd();

function read(relativePath: string): string {
  return fs.readFileSync(path.join(root, relativePath), "utf8");
}

function readJson<T>(relativePath: string): T {
  return JSON.parse(read(relativePath)) as T;
}

function expect(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(message);
  }
}

function expectMissingPath(relativePath: string): void {
  expect(!fs.existsSync(path.join(root, relativePath)), `${relativePath} should not exist`);
}

function expectNoFilesUnder(relativePath: string): void {
  const fullPath = path.join(root, relativePath);
  if (!fs.existsSync(fullPath)) {
    return;
  }
  const entries = fs.readdirSync(fullPath, { recursive: true, withFileTypes: true });
  const files = entries.filter((entry) => entry.isFile()).map((entry) => entry.name);
  expect(files.length === 0, `${relativePath} should not contain files: ${files.join(", ")}`);
}

function expectText(relativePath: string, needle: string): void {
  expect(read(relativePath).includes(needle), `${relativePath} is missing ${needle}`);
}

function parseRedirects(relativePath: string): string[][] {
  return read(relativePath)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => line.split(/\s+/));
}

function expectStaticRedirect(
  relativePath: string,
  source: string,
  destination: string,
  status = "301",
): void {
  const redirects = parseRedirects(relativePath);
  const found = redirects.some(
    ([actualSource, actualDestination, actualStatus]) =>
      actualSource === source && actualDestination === destination && actualStatus === status,
  );
  expect(found, `${relativePath} is missing ${source} -> ${destination} ${status}`);
}

function expectZeaburService(
  config: ZeaburConfig,
  name: string,
  rootDirectory: string,
  outputDirectory: string,
): void {
  const service = config.services?.find((candidate) => candidate.name === name);
  expect(Boolean(service), `zeabur.json is missing ${name} service`);
  expect(service?.type === "static", `zeabur.json ${name} service must be static`);
  expect(
    service?.root_directory === rootDirectory,
    `zeabur.json ${name} root_directory must be ${rootDirectory}`,
  );
  expect(
    service?.output_directory === outputDirectory,
    `zeabur.json ${name} output_directory must be ${outputDirectory}`,
  );
}

function checkZeabur(): void {
  const rootPackage = readJson<RootPackage>("package.json");
  expect(rootPackage.packageManager === "pnpm@12.5.1", "packageManager must pin pnpm@12.5.1");
  expect(
    rootPackage.engines?.pnpm === ">=12.5.1 <13",
    "engines.pnpm must accept the repo-pinned pnpm 12 installer",
  );
  const config = readJson<ZeaburConfig>("zeabur.json");
  expectZeaburService(config, "web", "apps/web", "build/client");
  const webZbpack = readJson<ZbpackConfig>("zbpack.web.json");
  expect(webZbpack.app_dir === "apps/web", "zbpack.web.json must select apps/web");
  expect(webZbpack.output_dir === "build/client", "zbpack.web.json must publish build/client");
  const webService = config.services?.find((candidate) => candidate.name === "web");
  for (const [source, buildCommand] of [
    ["zeabur.json", webService?.build_command],
    ["zbpack.web.json", webZbpack.build_command],
  ] as const) {
    expect(
      buildCommand?.includes("WEB_ASSET_BASE_URL=https://assets.berryon.ai/web-assets/") === true,
      `${source} must build Web bundles against the permanent asset CDN`,
    );
    expect(
      buildCommand?.includes("pnpm --filter=@repo/web build &&") === true,
      `${source} must pass the asset domain directly to the Web build, without Turbo env filtering`,
    );
    expect(
      buildCommand?.includes("scripts/publish-web-assets.ts") === true,
      `${source} must publish Web assets before deployment`,
    );
  }
  for (const [source, watchPaths] of [
    ["zeabur.json", webService?.watch_paths],
    ["zbpack.web.json", webZbpack.watch_paths],
  ] as const) {
    for (const dependency of ["apps/api/src/lib/r2.ts", "apps/api/scripts/publish-web-assets.ts"]) {
      expect(
        watchPaths?.includes(dependency) === true,
        `${source} must rebuild Web when ${dependency} changes`,
      );
    }
  }
  expect(
    !config.services?.some((service) => service.name === "marketing"),
    "zeabur.json must not deploy a separate marketing service",
  );

  const expectedApiStartCommand = "export NODE_ENV=production && pnpm db:migrate && pnpm start";
  const apiService = config.services?.find((candidate) => candidate.name === "api");
  const apiZbpack = readJson<ZbpackConfig>("zbpack.api.json");
  expect(Boolean(apiService), "zeabur.json is missing api service");
  expect(
    apiService?.root_directory === "apps/api",
    "zeabur.json api root_directory must be apps/api",
  );
  expect(
    apiService?.start_command === expectedApiStartCommand,
    "zeabur.json api must migrate before start",
  );
  expect(
    apiZbpack.start_command === expectedApiStartCommand,
    "zbpack.api.json api must migrate before start",
  );
  const apiDockerfile = read("apps/api/Dockerfile");
  expect(
    apiDockerfile.includes(
      "pnpm --filter @repo/api db:migrate && exec pnpm --filter @repo/api start",
    ),
    "apps/api/Dockerfile must run db:migrate before start",
  );
}

function checkWebConfig(): void {
  const caddy = read("apps/web/Caddyfile");
  expect(
    caddy.includes("import /usr/share/caddy/_redirects.caddy"),
    "Caddy must load generated redirects",
  );
  expectText("apps/web/package.json", "node scripts/generate-hosting.mjs");
  expect(caddy.includes("rewrite * /__spa-fallback.html"), "Caddy must serve the product shell");
  expect(
    caddy.includes("@static file {path} {path}/index.html"),
    "Caddy must serve public prerenders",
  );
  expect(caddy.includes('respond "Not Found" 404'), "Caddy must reject missing public pages");
  expect(
    !caddy.includes("rewrite * /index.html"),
    "Caddy must not use the homepage as SPA fallback",
  );
  for (const protocol of ["http", "https"]) {
    for (const hostname of ["berryon.art", "app.berryon.art"]) {
      expectText("scripts/cloudflare-redirect-worker.wrangler.toml", `${protocol}://${hostname}/*`);
    }
  }
  expectText(
    "scripts/cloudflare-redirect-worker.wrangler.toml",
    'pattern = "https://assets.berryon.art/web-assets/*", zone_name = "berryon.art"',
  );
  expectText("apps/web/public/robots.txt", "Allow: /");
  expectText("apps/web/public/robots.txt", "Sitemap: https://berryon.ai/sitemap-index.xml");
  expect(
    !read("apps/web/public/robots.txt").includes("User-agent: *\nDisallow: /"),
    "web robots.txt must not disallow all crawlers",
  );
  expect(
    !read("apps/web/public/_headers").includes("X-Robots-Tag: noindex, nofollow"),
    "apps/web/public/_headers must not globally noindex public pages",
  );
  expectText("apps/web/src/root.tsx", '{ name: "robots", content: "noindex,nofollow" }');

  const webPublicRedirects = [
    ["/landing", "https://berryon.ai/"],
    ["/welcome", "https://berryon.ai/"],
    ["/home", "/app"],
    ["/canvas", "/projects"],
    ["/settings", "/app"],
    ["/brand-setup", "/projects"],
    ["/explore", "/app"],
    ["/u", "/app"],
  ];
  for (const [source, destination] of webPublicRedirects) {
    expectStaticRedirect("apps/web/public/_redirects", source, destination);
  }

  for (const removedDirectory of [
    "apps/web/public/landing",
    "apps/web/public/changelog-assets",
    "apps/web/public/demo",
    "apps/web/src/components/landing",
    "apps/web/src/components/image-tools",
    "apps/web/src/pages/changelog",
  ]) {
    expectNoFilesUnder(removedDirectory);
  }

  for (const removedPath of [
    "apps/web/src/pages/landing.tsx",
    "apps/web/src/pages/landing-page.tsx",
    "apps/web/src/pages/image-tools.tsx",
    "apps/web/src/pages/legal.tsx",
    "apps/web/src/hooks/use-changelog-unread.ts",
    "apps/web/src/lib/image-tools.ts",
    "apps/web/src/lib/latest-changelog.ts",
    "apps/web/src/locales/en/changelog.ts",
    "apps/web/src/locales/en/legal.ts",
    "apps/web/src/locales/zh-CN/changelog.ts",
    "apps/web/src/locales/zh-CN/legal.ts",
  ]) {
    expectMissingPath(removedPath);
  }
}

function main(): void {
  checkZeabur();
  checkWebConfig();
  console.log("[ok] domain cutover source configuration is ready");
}

main();
