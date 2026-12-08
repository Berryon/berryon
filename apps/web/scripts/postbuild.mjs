// Runs after `react-router build`. A deployment can add `postbuild.local.mjs` next to this file
// for host-specific steps (sitemaps, hosting config); open-source builds have none.
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const local = fileURLToPath(new URL("./postbuild.local.mjs", import.meta.url));
if (existsSync(local)) await import(pathToFileURL(local).href);
