import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { productionAppRoutePaths } from "../src/lib/app-route-config.ts";

// Pin the platform image so its routing semantics cannot drift between checks.
const image =
  "zeabur/caddy-static@sha256:7e684a1594f0ed971d9376c165717fa2b879debd03ac3a4e3f723c64b9bddd5e";
const client = path.resolve(import.meta.dirname, "../build/client");
for (const file of [
  "_server.caddy",
  "_app-routes.caddy",
  "_redirects.caddy",
  "__spa-fallback.html",
])
  assert.ok(fs.existsSync(path.join(client, file)), `Missing ${file}; build Web first`);

const bootstrap = fs.mkdtempSync(path.join(os.tmpdir(), "berryon-hosting-"));
fs.writeFileSync(path.join(bootstrap, "Caddyfile"), "import /usr/share/caddy/_server.caddy\n");
const container = `berryon-hosting-${process.pid}`;
const mounts = ["-v", `${client}:/usr/share/caddy:ro`, "-v", `${bootstrap}:/etc/caddy:ro`];
const docker = (args) =>
  execFileSync("docker", args, {
    encoding: "utf8",
    timeout: 60000,
    stdio: ["ignore", "pipe", "pipe"],
  });

function request(url) {
  // Raw HTTP keeps error headers and never follows redirects or normalizes test paths.
  // HTTP/1.0 with Connection: close avoids chunked response framing.
  const result = spawnSync(
    "docker",
    ["exec", "-i", container, "nc", "-w", "2", "127.0.0.1", "8080"],
    {
      input: `GET ${url} HTTP/1.0\r\nHost: 127.0.0.1:8080\r\nConnection: close\r\n\r\n`,
      encoding: "utf8",
      timeout: 5000,
      maxBuffer: 8 * 1024 * 1024,
    },
  );
  const [headers, ...body] = (result.stdout ?? "").split("\r\n\r\n");
  const status = Number(headers.match(/HTTP\/\S+ (\d{3})/)?.[1]);
  return { status, headers, body: body.join("\r\n\r\n") };
}

let checked = 0;
function expect(url, status, body) {
  const response = request(url);
  assert.equal(response.status, status, `${url}: ${response.headers}`);
  if (body !== undefined) assert.equal(response.body, body, `${url}: wrong HTML shell`);
  checked += 1;
  return response;
}

try {
  docker([
    "run",
    "--rm",
    "--network",
    "none",
    ...mounts,
    image,
    "validate",
    "--config",
    "/etc/caddy/Caddyfile",
    "--adapter",
    "caddyfile",
  ]);
  docker(["run", "-d", "--rm", "--network", "none", "--name", container, ...mounts, image]);
  let ready = false;
  for (let attempt = 0; attempt < 30; attempt += 1) {
    if (request("/").status === 200) {
      ready = true;
      break;
    }
  }
  assert.ok(ready, "Caddy did not become ready");

  const publicPages = fs.globSync("**/index.html", { cwd: client });
  assert.ok(publicPages.length > 0, "No public prerenders");
  for (const file of publicPages) {
    const url = `/${file.replace(/(?:\/)?index\.html$/, "")}`;
    const html = fs.readFileSync(path.join(client, file), "utf8");
    expect(url, 200, html);
  }

  const redirects = fs
    .readFileSync(path.join(client, "_redirects"), "utf8")
    .split(/\r?\n/)
    .filter((line) => line.trim() && !line.trim().startsWith("#"))
    .map((line) => line.trim().split(/\s+/));
  const redirectPaths = new Set(redirects.map(([from]) => from));
  const shell = fs.readFileSync(path.join(client, "__spa-fallback.html"), "utf8");
  assert.ok(
    shell.includes('name="robots" content="noindex,nofollow"'),
    "App shell must stay noindex",
  );
  for (const route of productionAppRoutePaths()) {
    const url = route.replace(/:[\w-]+/g, "hosting-probe").replace(/\*$/, "legacy/nested");
    if (
      !redirectPaths.has(url) &&
      !publicPages.some((file) => `/${file.replace(/(?:\/)?index\.html$/, "")}` === url)
    )
      expect(url, 200, shell);
  }
  for (const url of [
    "/REVIEW/project/hosting-probe/",
    "/review/invite/hosting-probe///",
    "/review/project/%E4%BD%A0",
    "/review/project/hosting-probe?token=a%2Fb",
    "/assets",
  ])
    expect(url, 200, shell);
  assert.ok(
    expect("/assets/", 200, shell).headers.includes("no-cache"),
    "App HTML must revalidate",
  );
  assert.ok(
    expect("/assets/missing.js", 404).headers.includes("no-cache"),
    "Missing assets must not be immutable",
  );
  for (const [from, to, status] of redirects) {
    const response = expect(`${from}?token=a%2Fb&tab=billing`, Number(status));
    assert.equal(
      response.headers
        .split(/\r?\n/)
        .map((line) => line.trim())
        .find((line) => line.startsWith("Location:")),
      `Location: ${to}?token=a%2Fb&tab=billing`,
      `${from}: redirect lost query`,
    );
  }
  for (const url of [
    "/does-not-exist",
    "/zh-CN/does-not-exist",
    "/review/project",
    "/review/project/id/extra",
    "/review/invite/token/extra",
    "/review/project/a%2Fb",
    "/review%2fproject/id",
    "/admin/missing",
    "/brand-kits/a/extra",
    "/assets/missing.js",
    "/api",
    "/api/projects",
    "/dev/agent-panel-lab",
    "/.env",
    "/.git/config",
  ])
    expect(url, 404);
  for (const file of ["_server.caddy", "_app-routes.caddy", "_redirects.caddy"])
    for (const url of [
      `/${file}`,
      `//${file}`,
      `/${file}/`,
      `/x/../${file}`,
      `/%5F${file.slice(1)}`,
    ])
      expect(url, 404);

  const asset = fs.globSync("assets/**/*.js", { cwd: client })[0];
  assert.ok(asset, "No built JavaScript asset");
  const response = expect(`/${asset}`, 200, fs.readFileSync(path.join(client, asset), "utf8"));
  assert.ok(response.headers.includes("immutable"), "Hashed assets must be immutable");
  assert.ok(
    expect("/version.json", 200).headers.includes("no-store"),
    "Version must not be cached",
  );
  console.log(
    `[hosting] Caddy bootstrap validated; ${checked} HTTP checks passed (${publicPages.length} public pages)`,
  );
} catch (error) {
  const logs = spawnSync("docker", ["logs", container], { encoding: "utf8" });
  console.error((logs.stderr ?? "").slice(-4000));
  throw error;
} finally {
  spawnSync("docker", ["rm", "-f", container], { stdio: "ignore" });
  fs.rmSync(bootstrap, { recursive: true, force: true });
}
