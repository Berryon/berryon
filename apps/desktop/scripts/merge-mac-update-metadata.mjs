import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

function splitMetadata(text) {
  const match = text.match(/^(version: (.+)\nfiles:\n)((?: {2}.*\n)+)(path: [\s\S]*)$/);
  if (!match) throw new Error("Unrecognized latest-mac.yml layout");
  return { head: match[1], version: match[2], files: match[3], tail: match[4] };
}

export function mergeMacUpdateMetadata(x64Text, arm64Text) {
  const x64 = splitMetadata(x64Text);
  const arm64 = splitMetadata(arm64Text);
  if (x64.version !== arm64.version) {
    throw new Error(`macOS builds have different versions: ${x64.version} and ${arm64.version}`);
  }
  if (!arm64.files.includes("arm64") || x64.files.includes("arm64")) {
    throw new Error("Expected x64 metadata first and arm64 metadata second");
  }
  return `${x64.head}${x64.files}${arm64.files}${x64.tail}`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [x64Path, arm64Path] = process.argv.slice(2);
  if (!x64Path || !arm64Path) {
    throw new Error("Usage: merge-mac-update-metadata.mjs <x64.yml> <arm64.yml>");
  }
  const merged = mergeMacUpdateMetadata(
    readFileSync(x64Path, "utf8"),
    readFileSync(arm64Path, "utf8"),
  );
  writeFileSync(x64Path, merged);
  rmSync(arm64Path);
}
