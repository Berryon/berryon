import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { INKVEC_ASSETS, INKVEC_VENDOR_BASE_URL } from "../../web/src/lib/svg/inkvec-options.ts";

const clientDir = path.resolve(import.meta.dirname, "../../web/build/client");
const vendorPath = new URL(INKVEC_VENDOR_BASE_URL).pathname;

const pnpmCmd = process.platform === "win32" ? "corepack.cmd" : "corepack";
const result = spawnSync(pnpmCmd, ["pnpm@12.5.1", "--filter", "@repo/web", "build:bundle"], {
  stdio: "inherit",
  shell: process.platform === "win32",
  env: {
    ...process.env,
    VITE_SELF_HOST_MODE: "true",
    VITE_LOCAL_AUTO_LOGIN: "true",
    VITE_DESKTOP_MODE: "true",
    VITE_API_URL: "",
    VITE_INKVEC_VENDOR_BASE_URL: vendorPath,
  },
});

if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);

const vendorDir = path.join(clientDir, vendorPath);
mkdirSync(vendorDir, { recursive: true });
for (const [name, { bytes, sha256 }] of Object.entries(INKVEC_ASSETS)) {
  const url = `${INKVEC_VENDOR_BASE_URL}/${name}`;
  const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new Error(`Failed to download ${url}: ${response.status}`);
  const data = Buffer.from(await response.arrayBuffer());
  const digest = createHash("sha256").update(data).digest("hex");
  if (data.length !== bytes || digest !== sha256) throw new Error(`Checksum mismatch for ${url}`);
  writeFileSync(path.join(vendorDir, name), data);
  console.log(`[desktop:web] Bundled ${name} (${bytes} bytes)`);
}

const apacheLicense = readFileSync(
  path.resolve(import.meta.dirname, "../../../node_modules/typescript/LICENSE.txt"),
  "utf8",
);
if (!apacheLicense.includes("Version 2.0, January 2004")) {
  throw new Error("Expected the Apache License 2.0 text");
}
writeFileSync(
  path.join(vendorDir, "LICENSE.txt"),
  `Inkvec 0.3.1, https://github.com/logolabs/inkvec\n\n${apacheLicense}`,
);
