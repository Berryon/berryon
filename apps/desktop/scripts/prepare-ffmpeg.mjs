import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import path from "node:path";

export const sources = {
  ffmpeg: {
    url: "https://ffmpeg.org/releases/ffmpeg-9.1.tar.xz",
    sha256: "1a4d394ae63d190a526cd052eb4415c156b5c5e2df37efab41a7de0b8fde2433",
  },
  dav1d: {
    url: "https://download.videolan.org/pub/videolan/dav1d/1.5.5/dav1d-1.5.5.tar.xz",
    sha256: "ca96b1d0ba3f01f55de7231d775892b64994ba061aaeeaaa4f662a390b3abf9e",
  },
  zlib: {
    url: "https://github.com/madler/zlib/releases/download/v1.4/zlib-1.4.tar.gz",
    sha256: "02dd159783677a749c04adbdd02b55b8a2bcc7e054f51b76b549199a916ad584",
  },
};

const target = `${process.platform}-${process.arch}`;
const cache = path.resolve(import.meta.dirname, "../.ffmpeg-cache");
const output = path.join(cache, target);
const buildScript = path.join(import.meta.dirname, "build-ffmpeg.sh");
const manifest = path.join(output, "sha256.json");
export const extension = process.platform === "win32" ? ".exe" : "";
const binaries = ["ffmpeg", "ffprobe"].map((name) => name + extension);

function digest(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

function fingerprint() {
  const files = [
    import.meta.filename,
    buildScript,
    ...binaries.map((name) => path.join(output, name)),
  ];
  return JSON.stringify(
    Object.fromEntries(files.map((file) => [path.basename(file), digest(file)])),
  );
}

function unpack(name, { url, sha256 }, work) {
  const archive = path.join(cache, "sources", path.basename(url));
  if (!existsSync(archive) || digest(archive) !== sha256) {
    execFileSync("curl", ["-q", "-fsSL", "--proto", "=https", "--retry", "3", "-o", archive, url], {
      stdio: "inherit",
    });
  }
  if (digest(archive) !== sha256) throw new Error(`SHA-256 mismatch for ${url}`);
  mkdirSync(path.join(work, name));
  const file = path.basename(archive);
  copyFileSync(archive, path.join(work, file));
  execFileSync("tar", ["-xf", file, "--strip-components=1", "-C", name], {
    cwd: work,
    stdio: "inherit",
  });
}

export function prepareFFmpeg() {
  if (!["darwin-arm64", "darwin-x64", "linux-x64", "win32-x64"].includes(target)) {
    throw new Error(`Unsupported FFmpeg build target: ${target}`);
  }
  if (
    existsSync(manifest) &&
    binaries.every((name) => existsSync(path.join(output, name))) &&
    readFileSync(manifest, "utf8") === fingerprint()
  ) {
    console.log(`[desktop:ffmpeg] Verified cache at ${output}`);
    return output;
  }
  if (process.platform === "win32" && process.env.MSYSTEM !== "UCRT64") {
    throw new Error("Run the Windows FFmpeg build in MSYS2 UCRT64. See docs/desktop.md.");
  }
  mkdirSync(path.join(cache, "sources"), { recursive: true });
  const work = mkdtempSync(path.join(tmpdir(), "berryon-ffmpeg-"));
  try {
    for (const [name, source] of Object.entries(sources)) unpack(name, source, work);
    writeFileSync(
      path.join(work, "build.sh"),
      readFileSync(buildScript, "utf8").replaceAll("\r\n", "\n"),
    );
    execFileSync("bash", ["build.sh", String(availableParallelism())], {
      cwd: work,
      stdio: "inherit",
    });
    mkdirSync(output, { recursive: true });
    for (const name of binaries)
      copyFileSync(path.join(work, "ffmpeg", name), path.join(output, name));
    writeFileSync(manifest, fingerprint());
    return output;
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

if (import.meta.main) prepareFFmpeg();
