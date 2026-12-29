import { describe, expect, it } from "vitest";
import { parseVersion, verifyFrame, verifyLibraries, verifyStoryboard } from "./verify-ffmpeg.mjs";

const mach =
  "ffmpeg:\n\t/usr/lib/libSystem.B.dylib (compatibility version 1.0.0, current version 1356.0.0)";
const elf =
  "[Requesting program interpreter: /lib64/ld-linux-x86-64.so.2]\n 0x0001 (NEEDED) Shared library: [libc.so.6]";
const pe = "DLL Name: KERNEL32.dll\r\nDLL Name: api-ms-win-crt-runtime-l1-1-0.dll\r\n";

describe("FFmpeg dependencies", () => {
  it("accepts fully static Linux overrides without a dynamic loader", () => {
    const report =
      "Elf file type is EXEC (Executable file)\nThere is no dynamic section in this file.";
    expect(() => verifyLibraries("linux", report)).not.toThrow();
    expect(() => verifyLibraries("linux", `${report}\nINTERP`)).toThrow();
  });

  it.each([
    ["darwin", mach, "\t/opt/homebrew/lib/libavcodec.dylib (compatibility version 1.0.0)"],
    ["darwin", mach, "\t@rpath/libavutil.dylib (compatibility version 1.0.0)"],
    ["linux", elf, "0x0001 (NEEDED) Shared library: [libdav1d.so.7]"],
    ["linux", elf, "0x001d (RUNPATH) Library runpath: [/usr/local/lib]"],
    ["win32", pe, "DLL Name: libwinpthread-1.dll"],
    ["win32", pe, "DLL Name: zlib1.dll"],
  ])("allows only OS libraries on %s (%s)", (platform, valid, extra) => {
    expect(() => verifyLibraries(platform, valid)).not.toThrow();
    expect(() => verifyLibraries(platform, `${valid}\n${extra}`)).toThrow();
    expect(() => verifyLibraries(platform, "bad report")).toThrow();
  });
});

const lgpl =
  "GNU Lesser General Public\nLicense as published by the Free Software Foundation; either\nversion 2.1 of the License";
const version = "ffmpeg version 9.1 Copyright (c) 2000-2026\nconfiguration: --enable-small";
describe("FFmpeg version and license", () => {
  it("retains the release and configure arguments", () => {
    expect(parseVersion("ffmpeg", version, lgpl)).toEqual({
      version: "9.1",
      configuration: "--enable-small",
    });
  });
  it.each(["--enable-gpl", "--enable-nonfree", "'--enable-gpl'", "--enable-version3"])(
    "rejects %s",
    (flag) => {
      expect(() => parseVersion("ffmpeg", `${version} ${flag}`, lgpl)).toThrow(/LGPL/);
    },
  );
  it("requires the expected program, configuration and license", () => {
    expect(() => parseVersion("ffprobe", version, lgpl)).toThrow();
    expect(() => parseVersion("ffmpeg", "ffmpeg version 9.1\n", lgpl)).toThrow();
    expect(() => parseVersion("ffmpeg", version, "GNU General Public License")).toThrow();
  });
});

it("rejects incorrect metadata or a truncated PNG even when the tools exit successfully", () => {
  const metadata = JSON.stringify({
    streams: [{ width: 64, height: 48 }],
    format: { duration: "1.000000" },
  });
  const png = Buffer.from("89504e470d0a1a0a0000000d494844520000004000000030", "hex");
  expect(() => verifyFrame("{}", png)).toThrow(/dimensions/);
  expect(() => verifyFrame(metadata, png)).toThrow(/PNG/);
});

describe("FFmpeg storyboard", () => {
  const jpeg = (width, height) => {
    const bytes = Buffer.from("ffd8ffe000040000ffc0000b0800000000010000", "hex");
    bytes.writeUInt16BE(height, 13);
    bytes.writeUInt16BE(width, 15);
    return bytes;
  };

  it("accepts only a complete two by two sheet", () => {
    expect(() => verifyStoryboard(jpeg(1280, 960))).not.toThrow();
    expect(() => verifyStoryboard(jpeg(640, 480))).toThrow(/dimensions/);
    expect(() => verifyStoryboard(Buffer.from("not a jpeg"))).toThrow(/JPEG/);
  });
});
