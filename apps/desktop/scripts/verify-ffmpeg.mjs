import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const inspectors = {
  darwin: ["otool", "-arch", process.arch === "arm64" ? "arm64" : "x86_64", "-L"],
  linux: ["readelf", "-W", "-l", "-d"],
  win32: ["objdump", "-p"],
};

export function verifyLibraries(platform, report) {
  let libraries;
  let allowed;
  switch (platform) {
    case "darwin":
      libraries = report
        .trim()
        .split(/\r?\n/)
        .slice(1)
        .map((line) => line.trim().split(" (compatibility version")[0]);
      allowed = /^\/(?:usr\/lib|System\/Library)\/(?!.*\.\.)/;
      break;
    case "linux":
      if (
        report.includes("Elf file type is EXEC") &&
        report.includes("There is no dynamic section in this file.") &&
        !/INTERP|\(NEEDED\)/.test(report)
      )
        return;
      if (
        /\((?:RPATH|RUNPATH)\)/.test(report) ||
        !report.includes("[Requesting program interpreter: /lib64/ld-linux-x86-64.so.2]")
      ) {
        throw new Error("Unexpected ELF loader or search path");
      }
      libraries = Array.from(report.matchAll(/\(NEEDED\).*?\[([^\]]+)\]/g), (m) => m[1]);
      allowed =
        /^(?:lib(?:c|m)\.so\.6|libpthread\.so\.0|libdl\.so\.2|librt\.so\.1|ld-linux-x86-64\.so\.2)$/;
      break;
    case "win32":
      libraries = Array.from(report.matchAll(/DLL Name:\s*([^\r\n]+)/gi), (m) => m[1].trim());
      allowed =
        /^(?:advapi32|bcrypt|crypt32|gdi32|kernel32|msvcrt|ntdll|ole32|psapi|secur32|shell32|user32|ucrtbase|version|winmm|ws2_32|api-ms-win-(?:core|crt)-[a-z0-9-]+)\.dll$/i;
      break;
    default:
      throw new Error(`Unsupported platform: ${platform}`);
  }
  if (!libraries.length) throw new Error("No dependencies found in inspection output");
  for (const library of libraries) {
    if (!allowed.test(library)) throw new Error(`Non-system dependency: ${library}`);
  }
}

export function parseVersion(name, report, license) {
  const header = /^(ffmpeg|ffprobe) version (\d+(?:\.\d+)+)\s/.exec(report);
  const configuration = /^configuration:[ \t]*(.+)$/m.exec(report)?.[1]?.trim();
  if (!header || header[1] !== name || !configuration)
    throw new Error(`Unknown ${name} release or configuration`);
  if (
    /--enable-(?:gpl|nonfree|version3)\b/i.test(report) ||
    !/GNU Lesser General Public\s+License.*?version 2\.1 of the License/s.test(license)
  ) {
    throw new Error(`${name} must be LGPL 2.1 or later`);
  }
  return { version: header[2], configuration };
}

export function verifyFrame(metadata, png) {
  const { streams, format } = JSON.parse(metadata);
  if (streams?.[0]?.width !== 64 || streams[0].height !== 48 || Number(format?.duration) !== 1) {
    throw new Error("Incorrect sample dimensions or duration");
  }
  if (
    png.length < 45 ||
    png.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" ||
    png.readUInt32BE(16) !== 64 ||
    png.readUInt32BE(20) !== 48 ||
    png.subarray(-8).toString("hex") !== "49454e44ae426082"
  ) {
    throw new Error("Invalid PNG frame");
  }
}

export function verifyStoryboard(jpeg) {
  let offset = 2;
  if (jpeg.length < 4 || jpeg.readUInt16BE(0) !== 0xffd8) throw new Error("Invalid JPEG");
  while (offset + 9 <= jpeg.length) {
    const marker = jpeg.readUInt16BE(offset);
    if (marker >= 0xffc0 && marker <= 0xffc2) {
      if (jpeg.readUInt16BE(offset + 5) !== 960 || jpeg.readUInt16BE(offset + 7) !== 1280) {
        throw new Error("Incorrect storyboard dimensions");
      }
      return;
    }
    offset += 2 + jpeg.readUInt16BE(offset + 2);
  }
  throw new Error("JPEG has no frame header");
}

function run(file, args) {
  return execFileSync(file, args, {
    encoding: "utf8",
    timeout: 12000,
    env: process.platform === "win32" ? { SystemRoot: process.env.SystemRoot } : {},
  });
}

export function verifyBinary(name, file) {
  const [command, ...args] = inspectors[process.platform];
  const report = execFileSync(command, [...args, file], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, LC_ALL: "C" },
  });
  verifyLibraries(process.platform, report);
  return parseVersion(name, run(file, ["-version"]), run(file, ["-hide_banner", "-L"]));
}

export function verifySamples(ffmpeg, ffprobe) {
  const work = mkdtempSync(path.join(tmpdir(), "berryon-ffmpeg-test-"));
  try {
    const input = path.join(work, "source-media");
    for (const sample of ["h264.mp4", "hevc.mov", "vp8.webm", "vp9.webm", "av1.mp4"]) {
      copyFileSync(path.join(import.meta.dirname, "fixtures", sample), input);
      const format = sample.endsWith(".webm") ? "matroska" : "mov";
      const metadata = run(ffprobe, [
        "-v",
        "error",
        "-protocol_whitelist",
        "file",
        "-f",
        format,
        "-select_streams",
        "V:0",
        "-show_entries",
        "stream=width,height:format=duration",
        "-of",
        "json",
        input,
      ]);
      const output = path.join(work, `${sample}.png`);
      run(ffmpeg, [
        "-v",
        "error",
        "-ss",
        "0.5",
        "-i",
        input,
        "-frames:v",
        "1",
        "-an",
        "-f",
        "image2",
        output,
      ]);
      verifyFrame(metadata, readFileSync(output));
      const sheet = path.join(work, `${sample}.jpg`);
      run(ffmpeg, [
        ...["-v", "error", "-protocol_whitelist", "file", "-f", format, "-i", input, "-an"],
        ...["-vf", "fps=4/1,scale=640:-2,tile=2x2:color=white"],
        ...["-frames:v", "1", "-q:v", "4", sheet],
      ]);
      verifyStoryboard(readFileSync(sheet));
      console.log(`[desktop:ffmpeg] Probe and frame extraction passed: ${sample}`);
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
