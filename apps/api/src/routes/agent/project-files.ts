import { referenceIdSchema } from "@repo/shared";
import { z } from "zod";

export const projectDirectories = {
  references:
    "/references/ — use fs_list to find reference cards, then fs_read the returned .md paths for image roles before choosing edit targets and supporting references. Prefer confirming an inferred role with the user when a paid action depends on it.",
  brand: "/brand/kit.md — brand names, colors, fonts and logo usage",
  memory: "/memory/project.md — project facts, decisions, constraints and open loops",
  canvas:
    "/canvas/index.md — saved shapes and selection. /canvas/references.md — image IDs, revision lineage and upload times",
  tasks: "/tasks/index.md — generation history and individual charge receipts",
};
export type Area = keyof typeof projectDirectories;
export type FileEntry = { name: string; summary: string; content: string };
export interface ProjectFileView {
  revision: number;
  generatedAt: string;
  entries(
    area: Area,
    offset: number,
    limit: number,
    details: boolean,
    name?: string,
  ): Promise<FileEntry[]>;
}
const MAX_PAGE_CHARS = 8000;
const directory = z.enum(["brand", "memory", "canvas", "tasks", "references"]);
const id = /^[a-zA-Z0-9_:-]+(?:\.[a-zA-Z0-9_:-]+)*$/u;

// Delivery shapes have slash-separated IDs. Escape them as one opaque filename.
export function fileName(idValue: string) {
  return id.test(idValue) ? idValue : `~${Buffer.from(idValue).toString("base64url")}`;
}

export function parseProjectPath(path: string) {
  if (path === "/") return {};
  const parts = path.split("/");
  if (path === "/references/") return { area: "references" as const };
  if (parts[0] !== "" || parts.length > 3 || path.length > 7000) return null;
  const area = directory.safeParse(parts[1]);
  if (!area.success) return null;
  if (parts.length === 2) return { area: area.data };
  const file = parts[2];
  if (!file.endsWith(".md")) return null;
  const segment = file.slice(0, -3);
  let name = segment;
  if ((area.data === "canvas" || area.data === "references") && segment.startsWith("~")) {
    name = Buffer.from(segment.slice(1), "base64url").toString("utf8");
    if (fileName(name) !== segment || name.includes("..") || /[\\\p{Cc}]|:\/\//u.test(name))
      return null;
  } else if (!id.test(segment)) return null;
  if (area.data === "references" && !referenceIdSchema.safeParse(name).success) return null;
  if (
    area.data === "canvas" &&
    name !== "index" &&
    name !== "references" &&
    !name.startsWith("shape:")
  )
    return null;
  if (area.data === "tasks" && name !== "index" && !z.guid().safeParse(name).success) return null;
  if ((area.data === "memory" && name !== "project") || (area.data === "brand" && name !== "kit"))
    return null;
  return { area: area.data, name };
}

const pathSchema = z
  .string()
  .max(7000)
  .refine((path) => parseProjectPath(path) !== null, "Use a project file path.");
const offsetSchema = z.number().int().min(0).max(2_147_483_000).optional();
export const projectFileSchemas = {
  fs_list: z.strictObject({ path: pathSchema, offset: offsetSchema }),
  fs_read: z.strictObject({
    path: pathSchema,
    offset: offsetSchema,
    limit: z.number().int().min(1).max(MAX_PAGE_CHARS).optional(),
  }),
  fs_grep: z.strictObject({
    pattern: z.string().min(1).max(160),
    path: pathSchema.optional(),
    offset: offsetSchema,
  }),
};
export type FileTool = keyof typeof projectFileSchemas;

function page(lines: string[], offset: number, limit: number) {
  const output = [];
  let chars = 0;
  for (const line of lines.slice(0, limit)) {
    const preview = line.length >= MAX_PAGE_CHARS ? `${line.slice(0, MAX_PAGE_CHARS - 2)}…` : line;
    if (chars + preview.length + 1 > MAX_PAGE_CHARS) break;
    output.push(preview);
    chars += preview.length + 1;
  }
  return {
    content: output.join("\n"),
    nextOffset: lines.length > output.length ? offset + output.length : null,
  };
}

export async function queryProjectFiles(
  view: ProjectFileView,
  tool: FileTool,
  input: { path?: string; offset?: number; limit?: number; pattern?: string },
) {
  const path = input.path ?? "/";
  const target = parseProjectPath(path);
  if (!target) throw new Error("Invalid project path");
  const { area, name } = target;
  const offset = input.offset ?? 0;
  const header = `# ${path} | canvas revision ${view.revision} | generated ${view.generatedAt}\n`;
  const indexed = area === "canvas" || area === "tasks";
  const rowLimit = Math.min(input.limit ?? 40, 80);
  // An agent can open the advertised reference directory directly. Return the
  // same bounded paths as fs_list, including an empty page on a new canvas.
  if (tool === "fs_list" || (tool === "fs_read" && area === "references" && !name)) {
    if (name) throw new Error("Expected a project directory");
    if (!area)
      return {
        header,
        ...page(directory.options.map((d) => `/${d}`).slice(offset), offset, rowLimit),
      };
    const includeIndex = indexed && offset === 0;
    const entries = await view.entries(
      area,
      Math.max(0, offset - Number(indexed)),
      rowLimit + 1,
      false,
    );
    return {
      header,
      ...page(
        [
          ...(includeIndex ? [`/${area}/index.md`] : []),
          ...entries.map((e) => `/${area}/${fileName(e.name)}.md`),
        ],
        offset,
        rowLimit,
      ),
    };
  }
  if (tool === "fs_read") {
    if (!area || !name) throw new Error("Expected a project file");
    if (indexed && name === "index") {
      const entries = await view.entries(area, offset, rowLimit + 1, false);
      return {
        header,
        unit: "lines",
        ...page(
          entries.map((e) => e.summary),
          offset,
          rowLimit,
        ),
      };
    }
    const [entry] = await view.entries(area, 0, 1, true, name);
    if (!entry) throw new Error("Project file unavailable");
    const content = entry.content.slice(
      offset,
      offset + Math.min(input.limit ?? 4000, MAX_PAGE_CHARS),
    );
    return {
      header,
      unit: "characters",
      content,
      nextOffset: offset + content.length < entry.content.length ? offset + content.length : null,
    };
  }
  const pattern = input.pattern;
  if (!pattern || pattern.length > 160) throw new Error("Invalid search text");
  const matches: string[] = [];
  const incomplete: string[] = [];
  let chars = 0;
  for (const scope of area ? [area] : directory.options) {
    const isIndex = (scope === "canvas" || scope === "tasks") && name === "index";
    const specific = name && !isIndex ? name : undefined;
    const start = specific ? 0 : offset;
    for (let pos = start; pos < start + 128; pos += 16) {
      const entries = await view.entries(scope, pos, 16, !isIndex, specific);
      if (specific && !entries.length) throw new Error("Project file unavailable");
      for (const [entryIndex, entry] of entries.entries()) {
        const documents: [string, string][] = [];
        if ((!name || name === "index") && (scope === "canvas" || scope === "tasks"))
          documents.push(["index", entry.summary]);
        if (!isIndex) documents.push([entry.name, entry.content]);
        for (const [file, content] of documents) {
          for (const [i, line] of content.split("\n").entries()) {
            const at = line.indexOf(pattern);
            if (at < 0) continue;
            const match = `/${scope}/${fileName(file)}.md:${file === "index" && (scope === "canvas" || scope === "tasks") ? pos + entryIndex + 1 : i + 1}: ${line.slice(Math.max(0, at - 40), at + 200)}`;
            if (chars + match.length + 1 > MAX_PAGE_CHARS || matches.length === 24)
              return { header, matches, truncated: true };
            matches.push(match);
            chars += match.length + 1;
          }
        }
      }
      if (entries.length < 16 || specific) break;
      if (pos + 16 === start + 128) incomplete.push(`/${scope} offset ${pos + 16}`);
    }
  }
  return { header, matches, truncated: incomplete.length > 0, continueAt: incomplete };
}
