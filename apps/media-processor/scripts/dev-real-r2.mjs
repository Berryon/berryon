import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { appendFile, mkdir, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { experimental_readRawConfig } from "wrangler";

if (process.env.BERRYON_LOCAL_REAL_R2 !== "1") {
  console.error("Set BERRYON_LOCAL_REAL_R2=1 to allow public, create-only generation outputs.");
  process.exit(1);
}
const log = new URL("../../api/logs/local-real-r2.jsonl", import.meta.url);
await mkdir(new URL(".", log), { recursive: true });
const path = `/${randomUUID()}`;
const audit = createServer(async (req, res) => {
  const event = req.headers["x-audit-event"];
  const key = req.headers["x-audit-key"];
  const size = Number(req.headers["x-audit-size"]);
  const sha256 = req.headers["x-audit-sha256"];
  if (
    req.method !== "POST" ||
    req.url !== path ||
    !["attempt", "created", "exists"].includes(event) ||
    !/^generation-(results|prepared)\/[\w-]+\/[\w-]+\/\d+(?:_cover\.webp)?$/.test(key) ||
    !Number.isSafeInteger(size) ||
    size < 0 ||
    !/^[0-9a-f]{64}$/.test(sha256)
  ) {
    res.writeHead(400).end();
    return;
  }
  try {
    await appendFile(log, `${JSON.stringify({ at: new Date(), event, key, size, sha256 })}\n`, {
      mode: 0o600,
      flush: true,
    });
    res.writeHead(204).end();
  } catch {
    res.writeHead(500).end();
  }
});

const configFile = `.wrangler-real-r2-${process.pid}.json`;
try {
  audit.listen(0, "127.0.0.1");
  await once(audit, "listening");
  const { rawConfig } = experimental_readRawConfig({ config: "wrangler.jsonc" });
  const bucket = rawConfig.r2_buckets.find((entry) => entry.binding === "MEDIA_BUCKET");
  if (bucket?.bucket_name !== "berryon-images") throw new Error("Unexpected media bucket");
  const config = {
    ...rawConfig,
    main: "src/local-real-r2.ts",
    r2_buckets: [{ ...bucket, preview_bucket_name: bucket.bucket_name, remote: true }],
    define: {
      ...rawConfig.define,
      LOCAL_REAL_R2_CONTAINER_SLOT: JSON.stringify(`local-real-r2-${randomUUID()}`),
      LOCAL_R2_AUDIT_URL: JSON.stringify(`http://127.0.0.1:${audit.address().port}${path}`),
    },
  };
  await writeFile(configFile, JSON.stringify(config), { flag: "wx", mode: 0o600 });
  console.log(
    "LOCAL REAL R2 ENABLED — berryon-images writes are PUBLIC, create-only and retained.",
  );
  console.log("Audit log:", log.pathname);
  const wrangler = spawn(
    "wrangler",
    ["dev", "--config", configFile, "--port", process.env.PORT, "--inspector-port", "0"],
    { stdio: "inherit", env: { ...process.env, X_LOCAL_EXPLORER: "false" } },
  );
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"])
    process.once(signal, () => wrangler.kill(signal));
  const [code, signal] = await once(wrangler, "exit");
  process.exitCode = code ?? (signal === "SIGINT" ? 130 : 1);
} finally {
  audit.close();
  await rm(configFile, { force: true });
}
