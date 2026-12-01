/**
 * Notify IndexNow (Bing and other participating engines) that berryon.ai URLs changed.
 *
 * berryon.ai 301-redirects every path, including the key file, so submissions must use
 * host berryon.ai. The key file in apps/web/public is public on purpose: IndexNow verifies
 * ownership by fetching https://berryon.ai/{key}.txt. Submit only after that URL returns the key.
 *
 *   pnpm --filter @repo/web indexnow:submit -- --dry-run
 *   pnpm --filter @repo/web indexnow:submit
 *   pnpm --filter @repo/web indexnow:submit -- /pricing /styles
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { SITE_BASE_URL } from "../marketing/lib/routes.ts";

const site = new URL(SITE_BASE_URL);
export const INDEXNOW_HOST = site.host;
export const INDEXNOW_ORIGIN = site.origin;
export const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";
export const INDEXNOW_PUBLIC_DIRECTORY = path.resolve(import.meta.dirname, "../public");

const KEY_FILE_PATTERN = /^[a-zA-Z0-9-]{8,128}\.txt$/;

export const DEFAULT_INDEXNOW_PATHS = [
  "/",
  "/megastructure",
  "/ai-megastructure-video",
  "/megalophobia-pictures",
  "/seedream-5-lite",
  "/styles",
  "/pricing",
  "/photo-to-cartoon",
  "/photo-to-anime",
  "/photo-to-illustration",
  "/gpt-image-2",
  "/seedream-5-pro",
  "/seedream-5-5",
  "/kling-image-4-0",
  "/nano-banana-2",
  "/seedance-2-5-flash",
  "/zh-CN/seedance-2-5-flash",
  "/ja/seedance-2-5-flash",
  "/ko/seedance-2-5-flash",
  "/seedance-2-5-flash-vs-2-5",
  "/zh-CN/seedance-2-5-flash-vs-2-5",
  "/bald-filter",
  "/zh-CN/bald-filter",
  "/buzz-cut-filter",
  "/zh-CN/buzz-cut-filter",
  "/ai-hair-color-changer",
  "/zh-CN/ai-hair-color-changer",
  "/ja/ai-hair-color-changer",
  "/ko/ai-hair-color-changer",
  "/image-to-image",
  "/zh-CN/image-to-image",
  "/ai-product-photography",
  "/zh-CN/ai-product-photography",
  "/photo-restoration",
  "/zh-CN/photo-restoration",
  "/blog/consistent-brand-mascot-guide",
] as const;

export interface IndexNowKey {
  fileName: string;
  key: string;
  keyLocation: string;
}

export interface IndexNowRequest {
  host: string;
  key: string;
  keyLocation: string;
  urlList: string[];
}

type FetchImpl = (input: string, init?: RequestInit) => Promise<Response>;

export function findIndexNowKey(directory = INDEXNOW_PUBLIC_DIRECTORY): IndexNowKey {
  const fileNames = readdirSync(directory).filter((name) => {
    if (!KEY_FILE_PATTERN.test(name)) return false;
    const key = name.slice(0, -".txt".length);
    return readFileSync(path.join(directory, name), "utf8").trim() === key;
  });
  if (fileNames.length !== 1) {
    throw new Error(
      `Expected one IndexNow key file in ${directory} whose name and body are the key. Found ${fileNames.length}: ${fileNames.join(", ")}`,
    );
  }
  const fileName = fileNames[0] ?? "";
  const key = fileName.slice(0, -".txt".length);
  return { fileName, key, keyLocation: `${INDEXNOW_ORIGIN}/${fileName}` };
}

export function toIndexNowUrl(value: string): string {
  const raw = value.trim();
  if (!raw) throw new Error("IndexNow URL is empty");

  let url: URL;
  if (raw.startsWith("https://") || raw.startsWith("http://")) {
    url = new URL(raw);
  } else if (raw.startsWith("/")) {
    url = new URL(raw, INDEXNOW_ORIGIN);
  } else {
    url = new URL(`/${raw}`, INDEXNOW_ORIGIN);
  }

  if (url.origin !== INDEXNOW_ORIGIN) {
    throw new Error(`IndexNow URL must use ${INDEXNOW_ORIGIN}: ${value}`);
  }
  url.hash = "";
  return url.toString();
}

export function parseIndexNowArgs(argv: string[]) {
  const paths: string[] = [];
  let dryRun = false;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index] ?? "";
    if (arg === "--") continue;
    if (arg === "--dry-run") {
      dryRun = true;
      continue;
    }
    if (arg === "--url") {
      const value = argv[index + 1];
      if (!value) throw new Error("--url requires a path or absolute URL");
      paths.push(value);
      index += 1;
      continue;
    }
    if (arg.startsWith("--url=")) {
      paths.push(arg.slice("--url=".length));
      continue;
    }
    if (arg.startsWith("-")) throw new Error(`Unknown argument: ${arg}`);
    paths.push(arg);
  }

  return {
    dryRun,
    paths: paths.length > 0 ? paths : [...DEFAULT_INDEXNOW_PATHS],
  };
}

export function buildIndexNowRequest(
  keyInfo: IndexNowKey,
  paths: readonly string[],
): IndexNowRequest {
  const urlList = [...new Set(paths.map((value) => toIndexNowUrl(value)))];
  if (urlList.length < 1 || urlList.length > 10_000) {
    throw new Error(`IndexNow accepts 1 to 10000 URLs. Received ${urlList.length}.`);
  }
  return {
    host: INDEXNOW_HOST,
    key: keyInfo.key,
    keyLocation: keyInfo.keyLocation,
    urlList,
  };
}

export async function assertIndexNowKeyIsLive(
  keyInfo: IndexNowKey,
  fetchImpl: FetchImpl,
): Promise<void> {
  const response = await fetchImpl(keyInfo.keyLocation, { method: "GET" });
  const body = (await response.text()).trim();
  if (!response.ok || body !== keyInfo.key) {
    throw new Error(
      `IndexNow key file is not publicly available at ${keyInfo.keyLocation} (HTTP ${response.status}). Deploy the web app before submitting.`,
    );
  }
}

export async function postIndexNow(
  payload: IndexNowRequest,
  fetchImpl: FetchImpl,
  endpoint = INDEXNOW_ENDPOINT,
) {
  const response = await fetchImpl(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify(payload),
  });
  const body = await response.text();
  if (response.status !== 200 && response.status !== 202) {
    throw new Error(`IndexNow submission failed (HTTP ${response.status}): ${body}`);
  }
  return { status: response.status, body };
}

export async function runIndexNow(
  argv: string[],
  options: { fetchImpl?: FetchImpl; publicDirectory?: string; endpoint?: string } = {},
) {
  const fetchImpl = options.fetchImpl ?? fetch;
  const { dryRun, paths } = parseIndexNowArgs(argv);
  const keyInfo = findIndexNowKey(options.publicDirectory);
  const payload = buildIndexNowRequest(keyInfo, paths);
  if (dryRun) return { dryRun: true as const, payload };

  await assertIndexNowKeyIsLive(keyInfo, fetchImpl);
  const result = await postIndexNow(payload, fetchImpl, options.endpoint);
  return { dryRun: false as const, payload, ...result };
}

function isDirectRun() {
  const entry = process.argv[1];
  if (!entry) return false;
  return import.meta.url === pathToFileURL(entry).href;
}

if (isDirectRun()) {
  runIndexNow(process.argv.slice(2))
    .then((result) => {
      if (result.dryRun) {
        console.log(JSON.stringify(result.payload, null, 2));
        console.log("Dry run only. No IndexNow request was sent.");
        return;
      }
      console.log(
        `IndexNow accepted ${result.payload.urlList.length} URL(s) with HTTP ${result.status}.`,
      );
    })
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      console.error(message);
      process.exitCode = 1;
    });
}
