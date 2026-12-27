import { spawnSync } from "node:child_process";

const pnpmCmd = process.platform === "win32" ? "corepack.cmd" : "corepack";
const result = spawnSync(pnpmCmd, ["pnpm@12.5.1", "--filter", "@repo/web", "build:bundle"], {
  stdio: "inherit",
  env: {
    ...process.env,
    VITE_SELF_HOST_MODE: "true",
    VITE_LOCAL_AUTO_LOGIN: "true",
    VITE_DESKTOP_MODE: "true",
    VITE_API_URL: "",
  },
});

if (result.error) {
  throw result.error;
}
process.exit(result.status ?? 1);
