import { execFileSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { extension, prepareFFmpeg, sources } from "./prepare-ffmpeg.mjs";
import { verifyBinary, verifySamples } from "./verify-ffmpeg.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const desktopDir = path.resolve(__dirname, "..");
const repoRoot = path.resolve(desktopDir, "..", "..");
const apiDir = path.join(repoRoot, "apps", "api");
const webClientDir = path.join(repoRoot, "apps", "web", "build", "client");
const drizzleDir = path.join(apiDir, "drizzle");
const examplesDir = path.join(repoRoot, "examples");

const stageAppDir = path.join(desktopDir, "dist-package");
const stageResDir = path.join(desktopDir, "dist-resources");

rmSync(stageAppDir, { recursive: true, force: true });
rmSync(stageResDir, { recursive: true, force: true });
mkdirSync(stageAppDir, { recursive: true });
mkdirSync(stageResDir, { recursive: true });

cpSync(path.join(desktopDir, "dist"), path.join(stageAppDir, "dist"), { recursive: true });

const apiRequire = createRequire(path.join(apiDir, "package.json"));
const desktopRequire = createRequire(path.join(desktopDir, "package.json"));
const placedByDest = new Map();
const topLevelDeps = new Map();
const visitedPairs = new Set();

function findPackageDirOnDisk(pkgName, startDir) {
  let current = path.resolve(startDir);
  while (true) {
    const candidate = path.join(current, "node_modules", ...pkgName.split("/"));
    if (existsSync(path.join(candidate, "package.json"))) {
      return candidate;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return null;
}

function resolvePackageRoot(pkgName, fromRequire, searchFromDir) {
  let resolved = null;
  try {
    resolved = path.dirname(fromRequire.resolve(`${pkgName}/package.json`));
  } catch {
    try {
      const entry = fromRequire.resolve(pkgName);
      let current = path.dirname(entry);
      while (current !== path.dirname(current)) {
        const candidate = path.join(current, "package.json");
        if (existsSync(candidate)) {
          const parsed = JSON.parse(readFileSync(candidate, "utf8"));
          if (parsed.name === pkgName) {
            resolved = current;
            break;
          }
        }
        current = path.dirname(current);
      }
    } catch {
      resolved = findPackageDirOnDisk(pkgName, searchFromDir);
    }
  }
  const finalPath = resolved ?? findPackageDirOnDisk(pkgName, searchFromDir);
  if (!finalPath) return null;
  try {
    return realpathSync(finalPath);
  } catch {
    return path.resolve(finalPath);
  }
}

function findVisiblePlacedRoot(fromDestDir, pkgName) {
  let current = path.resolve(fromDestDir);
  const root = path.resolve(stageAppDir);
  while (true) {
    const candidate = path.join(current, "node_modules", ...pkgName.split("/"));
    if (placedByDest.has(candidate)) {
      return placedByDest.get(candidate);
    }
    if (current === root) break;
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return null;
}

function copyPackageTree(pkgName, fromRequire, searchFromDir, parentDestDir = stageAppDir) {
  if (pkgName === "electron") return;
  const realPkgRoot = resolvePackageRoot(pkgName, fromRequire, searchFromDir);
  if (!realPkgRoot) return;

  const visibleRoot = findVisiblePlacedRoot(parentDestDir, pkgName);
  if (visibleRoot === realPkgRoot) return;

  const topDest = path.join(stageAppDir, "node_modules", ...pkgName.split("/"));
  const dest = placedByDest.has(topDest)
    ? path.join(parentDestDir, "node_modules", ...pkgName.split("/"))
    : topDest;

  const visitKey = `${dest}::${realPkgRoot}`;
  if (visitedPairs.has(visitKey)) return;
  visitedPairs.add(visitKey);

  const pkgJsonPath = path.join(realPkgRoot, "package.json");
  const pkgJson = existsSync(pkgJsonPath)
    ? JSON.parse(readFileSync(pkgJsonPath, "utf8"))
    : { version: "0.0.0" };

  if (placedByDest.get(dest) !== realPkgRoot) {
    mkdirSync(path.dirname(dest), { recursive: true });
    cpSync(realPkgRoot, dest, {
      recursive: true,
      dereference: true,
      filter: (src) => path.basename(src) !== "node_modules",
    });
    placedByDest.set(dest, realPkgRoot);
  }
  if (dest === topDest) {
    topLevelDeps.set(pkgName, pkgJson.version ?? "0.0.0");
  }

  if (!existsSync(pkgJsonPath)) return;
  const childRequire = createRequire(pkgJsonPath);
  const deps = {
    ...(pkgJson.dependencies ?? {}),
    ...(pkgJson.optionalDependencies ?? {}),
    ...(pkgJson.peerDependencies ?? {}),
  };
  for (const depName of Object.keys(deps)) {
    if (depName === "electron") continue;
    const beforeSize = visitedPairs.size;
    copyPackageTree(depName, childRequire, realPkgRoot, dest);
    if (visitedPairs.size === beforeSize && !findVisiblePlacedRoot(dest, depName)) {
      copyPackageTree(depName, apiRequire, apiDir, dest);
    }
  }
}

const apiExternals = [
  "sharp",
  "@electric-sql/pglite",
  "@fontpkg/noto-sans-cjk-sc",
  "dejavu-fonts-ttf",
  "@mastra/pg",
  "@mastra/core",
  "ai",
  "@ai-sdk/provider-utils",
  "fontkit",
  "postgres",
  "undici",
  "@sentry/node",
  "@sentry/hono",
];
for (const pkgName of apiExternals) {
  copyPackageTree(pkgName, apiRequire, apiDir, stageAppDir);
}
copyPackageTree("electron-updater", desktopRequire, desktopDir, stageAppDir);

const desktopPkg = JSON.parse(readFileSync(path.join(desktopDir, "package.json"), "utf8"));
writeFileSync(
  path.join(stageAppDir, "package.json"),
  `${JSON.stringify(
    {
      name: "berryon-desktop",
      version: desktopPkg.version,
      productName: "Berryon",
      description: desktopPkg.description,
      main: "./dist/main/index.cjs",
      author: "Berryon Contributors",
      license: "AGPL-3.0-only",
      homepage: "https://github.com/Berryon/berryon",
      repository: "https://github.com/Berryon/berryon",
      dependencies: Object.fromEntries(topLevelDeps.entries()),
    },
    null,
    2,
  )}\n`,
);

if (!existsSync(webClientDir)) {
  throw new Error(`Missing built web client at ${webClientDir}. Run build:web first.`);
}
cpSync(webClientDir, path.join(stageResDir, "web-client"), { recursive: true });
cpSync(drizzleDir, path.join(stageResDir, "drizzle"), { recursive: true });
cpSync(examplesDir, path.join(stageResDir, "examples"), { recursive: true });

const binDir = path.join(stageResDir, "bin");
mkdirSync(binDir, { recursive: true });
if (process.env.BERRYON_SKIP_BUNDLED_FFMPEG === "true") {
  console.warn("[desktop:stage] Skipping FFmpeg for local development.");
} else {
  const overrides = {
    ffmpeg: process.env.BERRYON_BUNDLE_FFMPEG?.trim(),
    ffprobe: process.env.BERRYON_BUNDLE_FFPROBE?.trim(),
  };
  const notices = ["Berryon uses FFmpeg under the GNU LGPL version 2.1 or later."];
  let cache;
  for (const [name, override] of Object.entries(overrides)) {
    const file = name + extension;
    if (!override) cache ??= prepareFFmpeg();
    const src = override || path.join(cache, file);
    const target = path.join(binDir, file);
    copyFileSync(realpathSync(src), target);
    if (process.platform !== "win32") chmodSync(target, 0o755);
    const { version, configuration } = verifyBinary(name, target);
    notices.push(
      `${name} ${version} — https://ffmpeg.org/releases/ffmpeg-${version}.tar.xz\n./configure ${configuration}`,
    );
    console.log(`[desktop:stage] Verified ${file} from ${src}`);
  }
  verifySamples(path.join(binDir, `ffmpeg${extension}`), path.join(binDir, `ffprobe${extension}`));
  if (cache) {
    notices.push("Unmodified sources for the Berryon build (SHA-256)");
    for (const { url, sha256 } of Object.values(sources)) notices.push(`${url}\n${sha256}`);
  }
  writeFileSync(path.join(binDir, "FFmpeg.txt"), `${notices.join("\n\n")}\n`);
  copyFileSync(
    path.join(desktopDir, "resources", "FFmpeg-LICENSES.txt"),
    path.join(binDir, "FFmpeg-LICENSES.txt"),
  );
}

const stageRequire = createRequire(path.join(stageAppDir, "package.json"));
const smokeTargets = [
  { name: "sharp", mode: "cjs" },
  { name: "@electric-sql/pglite", mode: "esm" },
  { name: "@mastra/core/agent", mode: "esm" },
  { name: "@mastra/pg", mode: "esm" },
  { name: "ai", mode: "esm" },
  { name: "@ai-sdk/provider-utils", mode: "esm" },
  { name: "electron-updater", mode: "cjs" },
  { name: "@sentry/node", mode: "esm" },
  { name: "@sentry/hono", mode: "esm" },
];

const probeEntries = [];
for (const target of smokeTargets) {
  try {
    const resolved = stageRequire.resolve(target.name);
    probeEntries.push({ ...target, url: pathToFileURL(resolved).href });
  } catch {
    const parts = target.name.split("/");
    const pkgPath = path.join(stageAppDir, "node_modules", ...parts, "package.json");
    if (existsSync(pkgPath)) {
      throw new Error(`Staged package ${target.name} exists on disk but failed to resolve`);
    }
    probeEntries.push({
      ...target,
      url: pathToFileURL(path.join(stageAppDir, "node_modules", ...parts)).href,
      optional: true,
    });
  }
}

const smokeScript = `
const targets = ${JSON.stringify(probeEntries)};
for (const t of targets) {
  if (t.optional) continue;
  await import(t.url);
}
console.log("[desktop:stage] Isolated smoke imports passed (" + targets.filter((t) => !t.optional).length + " modules).");
`;
execFileSync(process.execPath, ["--input-type=module", "-e", smokeScript], {
  cwd: os.tmpdir(),
  stdio: "inherit",
  env: {
    PATH: process.env.PATH ?? "",
    HOME: process.env.HOME ?? os.tmpdir(),
    TMPDIR: os.tmpdir(),
  },
});

console.log(
  `[desktop:stage] Staged ${placedByDest.size} package instances (${topLevelDeps.size} top-level) and static resources.`,
);
