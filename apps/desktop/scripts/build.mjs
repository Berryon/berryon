import { readdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { parseAccountBuild } from "../src/main/account-build.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const desktopDir = path.resolve(__dirname, "..");
const distDir = path.join(desktopDir, "dist");

const deliverableSkillsDir = path.resolve(desktopDir, "../api/src/routes/agent/deliverable-skills");

const bundledDeliverableSkills = {
  name: "bundled-deliverable-skills",
  setup(builder) {
    builder.onLoad({ filter: /[\\/]deliverable-skills[\\/]index\.ts$/ }, () => {
      const files = readdirSync(deliverableSkillsDir)
        .filter((name) => name.endsWith(".skill.ts"))
        .sort();
      const imports = files.map((name, i) => `import skill${i} from "./${name}";`);
      const names = files.map((_, i) => `skill${i}`).join(", ");
      return {
        contents: `${imports.join("\n")}\nexport const loadDeliverableSkills = () => [${names}];\n`,
        loader: "ts",
        resolveDir: deliverableSkillsDir,
        watchFiles: files.map((name) => path.join(deliverableSkillsDir, name)),
      };
    });
  },
};

const accountBuild = parseAccountBuild(process.env);

rmSync(distDir, { recursive: true, force: true });

await build({
  entryPoints: [path.join(desktopDir, "src/main/index.ts")],
  outfile: path.join(distDir, "main/index.cjs"),
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node24",
  external: ["electron", "electron-updater"],
  define: { __BERRYON_ACCOUNT_BUILD__: JSON.stringify(accountBuild) },
  sourcemap: true,
});

await build({
  entryPoints: [path.join(desktopDir, "src/preload/index.ts")],
  outfile: path.join(distDir, "preload/index.cjs"),
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node24",
  external: ["electron"],
  sourcemap: true,
});

await build({
  entryPoints: [path.join(desktopDir, "src/backend/entry.ts")],
  outfile: path.join(distDir, "backend/entry.mjs"),
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node24",
  plugins: [bundledDeliverableSkills],
  banner: {
    js: 'import { createRequire as __createRequire } from "node:module"; const require = __createRequire(import.meta.url);',
  },
  external: [
    "sharp",
    "@electric-sql/pglite",
    "@fontpkg/noto-sans-cjk-sc",
    "dejavu-fonts-ttf",
    "@mastra/pg",
    "@mastra/core",
    "fontkit",
    "postgres",
    "undici",
    "@sentry/node",
    "@sentry/hono",
  ],
  sourcemap: true,
});

console.log(
  `[desktop:build] Built main, preload, and backend bundles (account ${accountBuild.requireAccount ? "required" : "optional"}, web ${accountBuild.webOrigin}, api ${accountBuild.apiOrigin}).`,
);
