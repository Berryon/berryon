import { existsSync, globSync, readdirSync, readFileSync, statSync } from "node:fs";
import { isBuiltin } from "node:module";
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { parseSync, Visitor } from "oxc-parser";
import postcss from "postcss";

const WEB = "apps/web";
const RUNNER = `${WEB}/scripts/run-tests.mjs`;
const TEST_FILE = /\.test\.tsx?$/;
const CODE_FILE = /\.[cm]?[jt]sx?$/;
const ROOT_INPUT =
  /^(?:package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|\.nvmrc|\.npmrc|tsconfig[^/]*\.json|patches\/.+)$/;
const PACKAGE_CONFIG = /^[^/]+\/[^/]+\/(?:package\.json|tsconfig[^/]*\.json)$/;
const WEB_CONFIG = /^apps\/web\/[^/]+\.config\.[cm]?[jt]s$/;
const EXTENSIONS = [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs", ".json"];
const CALL_HINT =
  /import\.meta|\brequire\b|getBuiltinModule|\bnew\s+URL\b|\bexport\s*\{\s*\}\s*from\b/;

const SAFE_BUILTINS = new Set(
  "assert async_hooks buffer crypto events http https net os path perf_hooks querystring stream string_decoder test timers url util zlib".split(
    " ",
  ),
);
const SAFE_TEST_PACKAGES = new Set([
  "@testing-library/dom",
  "@testing-library/react",
  "fast-check",
  "happy-dom",
]);

const isFile = (path) => statSync(path, { throwIfNoEntry: false })?.isFile() ?? false;
const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));

function listFiles(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
}

function literal(node) {
  if (node?.type === "Literal" && typeof node.value === "string") return node.value;
  if (node?.type === "TemplateLiteral" && !node.expressions.length) {
    return node.quasis[0].value.cooked;
  }
  return null;
}

function isImportMeta(node, property) {
  return (
    node?.type === "MemberExpression" &&
    node.object.type === "MetaProperty" &&
    node.object.meta.name === "import" &&
    (!property || node.property.name === property)
  );
}

function readCode(file, source) {
  const parsed = parseSync(file, source);
  const found = { imports: [], globs: [], urls: [], problem: null, opaque: null };
  if (parsed.errors.length) {
    found.problem = "it does not parse";
    return found;
  }
  const { staticImports, staticExports, dynamicImports } = parsed.module;
  for (const { start, moduleRequest } of staticImports) {
    if (!/^import\s+type\b(?!\s*(?:,|from\b))/.test(source.slice(start, start + 200))) {
      found.imports.push(moduleRequest.value);
    }
  }
  for (const { start, entries } of staticExports) {
    if (/^export\s+type\b/.test(source.slice(start, start + 200))) continue;
    for (const { moduleRequest } of entries) {
      if (moduleRequest) found.imports.push(moduleRequest.value);
    }
  }
  if (!dynamicImports.length && !CALL_HINT.test(source)) return found;

  const addSpecifier = (node) => {
    const value = literal(node);
    if (value === null) found.opaque = "a computed import";
    else found.imports.push(value);
  };
  new Visitor({
    ImportExpression: (node) => addSpecifier(node.source),
    ExportNamedDeclaration(node) {
      if (node.source && !node.specifiers.length) addSpecifier(node.source);
    },
    TSExternalModuleReference: (node) => addSpecifier(node.expression),
    MemberExpression(node) {
      if (isImportMeta(node, "resolve")) found.opaque = "import.meta.resolve";
      if (isImportMeta(node) && node.computed) found.opaque = "a computed import.meta property";
    },
    Identifier(node) {
      if (node.name === "getBuiltinModule") found.opaque = "getBuiltinModule";
    },
    CallExpression({ callee, arguments: args }) {
      if (callee.type === "Identifier" && callee.name === "require") addSpecifier(args[0]);
      if (!isImportMeta(callee, "glob")) return;
      const patterns = args[0]?.type === "ArrayExpression" ? args[0].elements : [args[0]];
      const values = patterns.map(literal);
      const options = args[1];
      const plainOptions =
        !options ||
        (options.type === "ObjectExpression" &&
          options.properties.every((entry) => entry.key && entry.key.name !== "base"));
      if (values.includes(null) || !plainOptions) found.opaque = "a computed import.meta.glob";
      else found.globs.push(...values.filter((value) => !value.startsWith("!")));
    },
    NewExpression({ callee, arguments: args }) {
      if (callee.name !== "URL" || !isImportMeta(args[1], "url")) return;
      const value = literal(args[0]);
      if (value) found.urls.push(value);
    },
  }).visit(parsed.program);
  return found;
}

function readCss(source) {
  const imports = [];
  postcss.parse(source).walkAtRules(/^(?:import|reference)$/, ({ params }) => {
    const target = /^(?:url\(\s*)?["']?([^"')\s]+)/.exec(params)?.[1];
    if (target) imports.push(target);
  });
  return imports;
}

function createResolver(root) {
  const web = join(root, WEB);
  const tsconfig = readJson(join(web, "tsconfig.json"));
  const paths = Object.entries(tsconfig.compilerOptions?.paths ?? {});
  const manifests = new Map();
  const workspaces = new Map();

  const manifestAt = (dir) => {
    if (!manifests.has(dir)) {
      const path = join(dir, "package.json");
      manifests.set(dir, existsSync(path) ? readJson(path) : null);
    }
    return manifests.get(dir);
  };
  for (const path of globSync("{apps,packages}/*/package.json", { cwd: root })) {
    const dir = join(root, dirname(path));
    const { name } = manifestAt(dir);
    if (name) workspaces.set(name, dir);
  }

  const ownerManifest = (file) => {
    for (let dir = dirname(file); ; dir = dirname(dir)) {
      const manifest = manifestAt(dir);
      if (manifest || dir === root || dir === dirname(dir)) return manifest;
    }
  };

  const candidates = (path) => {
    const stem = /\.[cm]?jsx?$/.test(path) ? path.slice(0, -extname(path).length) : null;
    return [
      path,
      ...EXTENSIONS.map((extension) => path + extension),
      ...EXTENSIONS.map((extension) => join(path, `index${extension}`)),
      ...(stem ? EXTENSIONS.map((extension) => stem + extension) : []),
    ].filter(isFile);
  };

  const alias = (specifier) => {
    for (const [pattern, targets] of paths) {
      const [prefix, suffix] = pattern.split("*");
      if (suffix === undefined) {
        if (specifier === pattern) return targets.map((target) => resolve(web, target));
      } else if (specifier.startsWith(prefix) && specifier.endsWith(suffix)) {
        const matched = specifier.slice(prefix.length, specifier.length - suffix.length);
        return targets.map((target) =>
          resolve(
            web,
            target.replace("*", () => matched),
          ),
        );
      }
    }
    return null;
  };

  const exportTargets = (value) => {
    if (typeof value === "string") return [value];
    return Object.entries(value ?? {}).flatMap(([condition, target]) =>
      condition === "types" ? [] : exportTargets(target),
    );
  };

  const workspaceFiles = (name, specifier) => {
    const dir = workspaces.get(name);
    const subpath = `.${specifier.slice(name.length)}`;
    const { exports, main } = manifestAt(dir);
    let targets = [];
    if (typeof exports === "string") targets = subpath === "." ? [exports] : [];
    else if (exports) targets = exportTargets(exports[subpath]);
    else targets = [subpath === "." ? (main ?? "index") : subpath];
    return targets.flatMap((target) => candidates(join(dir, target)));
  };

  return {
    globBase(pattern) {
      if (pattern.startsWith("/")) return join(web, pattern);
      return alias(pattern)?.[0] ?? null;
    },
    resolve(specifier, importer) {
      if (/^(?:https?|data):/.test(specifier)) return { files: [] };
      const clean = specifier.replace(/\?.*$/, "");
      if (isBuiltin(clean)) {
        const name = clean.replace(/^node:/, "").split("/")[0];
        return SAFE_BUILTINS.has(name) ? { files: [] } : { files: [], opaque: clean };
      }
      const local = /^\.{1,2}(?:\/|$)/.test(clean) ? [resolve(dirname(importer), clean)] : null;
      const mapped = local ?? alias(clean);
      if (mapped) {
        const files = mapped.flatMap(candidates);
        if (files.length || local) return { files, unresolved: !files.length };
      }
      const name = clean
        .split("/")
        .slice(0, clean.startsWith("@") ? 2 : 1)
        .join("/");
      if (workspaces.has(name)) {
        const files = workspaceFiles(name, clean);
        return { files, unresolved: !files.length };
      }
      const version = ownerManifest(importer)?.dependencies?.[name];
      if (version && !/^(?:workspace|file|link):/.test(version)) return { files: [] };
      if (SAFE_TEST_PACKAGES.has(name)) return { files: [] };
      return { files: [], opaque: name };
    },
  };
}

export function buildImportGraph(root, entries) {
  const resolver = createResolver(root);
  const modules = new Map();
  const importers = new Map();
  const pending = [...entries];

  const visit = (file) => {
    const info = { imports: new Set(), unresolved: null, opaque: null };
    modules.set(file, info);
    const link = (target) => {
      if (target.includes(`${sep}node_modules${sep}`)) return;
      info.imports.add(target);
      if (!importers.has(target)) importers.set(target, new Set());
      importers.get(target).add(file);
      if (!modules.has(target)) pending.push(target);
    };
    if (file.endsWith(".css")) {
      for (const specifier of readCss(readFileSync(file, "utf8"))) {
        const path = resolve(dirname(file), specifier);
        if (isFile(path)) link(path);
        else if (specifier.startsWith(".")) info.unresolved = specifier;
      }
      return;
    }
    if (!CODE_FILE.test(file)) return;
    const found = readCode(file, readFileSync(file, "utf8"));
    info.unresolved = found.problem;
    info.opaque = found.opaque;
    for (const specifier of new Set(found.imports)) {
      const result = resolver.resolve(specifier, file);
      if (result.unresolved) info.unresolved = specifier;
      if (result.opaque) info.opaque = result.opaque;
      result.files.forEach(link);
    }
    for (const pattern of found.globs) {
      const relativePattern = /^\.{1,2}\//.test(pattern);
      const base = relativePattern ? pattern : resolver.globBase(pattern);
      if (!base) info.unresolved = pattern;
      else
        for (const match of globSync(base, { cwd: dirname(file) })) {
          const path = resolve(dirname(file), match);
          if (path !== file && isFile(path)) link(path);
        }
    }
    for (const specifier of found.urls) {
      if (!/^\.{1,2}\//.test(specifier)) continue;
      const path = resolve(dirname(file), specifier.replace(/[?#].*$/, ""));
      if (isFile(path)) link(path);
    }
  };

  while (pending.length) {
    const file = pending.pop();
    if (!modules.has(file)) visit(file);
  }
  return { modules, importers };
}

function reach(starts, next) {
  const seen = new Set(starts);
  for (const file of seen) for (const other of next(file) ?? []) seen.add(other);
  return seen;
}

function select(root, changed) {
  const web = join(root, WEB);
  const all = (reason) => ({ all: true, reason });
  const show = (file) => relative(root, file).split(sep).join("/");
  if (!changed.length) return all("no changed files were given");

  const names = new Map();
  for (const path of changed) {
    const file = resolve(root, path);
    const name = show(file);
    if (name.startsWith("../") || isAbsolute(name)) return all(`${path} is outside the repository`);
    if (ROOT_INPUT.test(name) || WEB_CONFIG.test(name)) return all(`${name} is configuration`);
    names.set(file, name);
  }

  const runner = join(root, RUNNER);
  const harness = [
    runner,
    ...Array.from(
      readFileSync(runner, "utf8").matchAll(/scripts\/[\w./-]+\.[cm]?[jt]s/g),
      ([path]) => join(web, path),
    ).filter(isFile),
  ];
  const sources = ["src", "marketing"]
    .flatMap((dir) => listFiles(join(web, dir)))
    .filter((file) => CODE_FILE.test(file));
  const { modules, importers } = buildImportGraph(root, [...harness, ...sources]);

  const harnessFiles = reach(harness, (file) => modules.get(file)?.imports);
  for (const file of harnessFiles) {
    const { unresolved } = modules.get(file) ?? {};
    if (unresolved) return all(`${show(file)} cannot be analysed: ${unresolved}`);
  }
  const packageOf = (name) => /^(?:apps|packages)\/[^/]+(?=\/)/.exec(name)?.[0];
  const webPackages = new Set([WEB, ...[...modules.keys()].map((file) => packageOf(show(file)))]);
  for (const [file, name] of names) {
    if (harnessFiles.has(file)) return all(`${name} is part of the test runner`);
    const owner = packageOf(name);
    if (!owner || !webPackages.has(owner)) continue;
    if (!isFile(file)) return all(`${name} was deleted, renamed or is not a file`);
    if (PACKAGE_CONFIG.test(name)) return all(`${name} is configuration`);
    if (modules.has(file)) continue;
    const unreachable = CODE_FILE.test(name) || !name.startsWith(`${owner}/src/`);
    if (owner === WEB || !unreachable) return all(`${name} is not in the import graph`);
  }

  const affected = reach(names.keys(), (file) => importers.get(file));
  for (const file of affected) {
    const { unresolved } = modules.get(file) ?? {};
    if (unresolved) return all(`${show(file)} cannot be analysed: ${unresolved}`);
  }
  const opaque = [...modules].filter(([, info]) => info.opaque || info.unresolved);
  const unknown = reach(
    opaque.map(([file]) => file),
    (file) => importers.get(file),
  );
  return sources
    .filter((file) => TEST_FILE.test(file) && (affected.has(file) || unknown.has(file)))
    .map((file) => relative(web, file).split(sep).join("/"))
    .sort();
}

export function selectRelatedTests({ root, changed }) {
  try {
    return select(resolve(root), changed);
  } catch (error) {
    return { all: true, reason: `the import graph failed: ${error.message}` };
  }
}
