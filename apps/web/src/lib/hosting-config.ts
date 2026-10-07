/** Compile only the route syntax used by the production App router into Caddy's RE2 matcher. */
export function compileAppRouteMatcher(paths: readonly string[]): string {
  if (!paths.length) throw new Error("No production App routes");
  const patterns = [...new Set(paths)].map((path) => {
    if (!path.startsWith("/") || path === "/" || path === "/*") {
      throw new Error(`Unsupported hosting App route: ${path}`);
    }
    const segments = path.slice(1).split("/");
    const splat = segments.at(-1) === "*";
    if (splat) segments.pop();
    const pattern = segments.map((segment) => {
      if (/^:[\w-]+$/.test(segment)) return "[^/]+";
      if (!/^[\w.~-]+$/.test(segment)) {
        throw new Error(`Unsupported hosting App route: ${path}`);
      }
      return segment.replaceAll(".", "[.]");
    });
    return `/${pattern.join("/")}${splat ? "(?:/.*)?" : ""}`;
  });
  // React Router ignores case and permits trailing slashes when matching to the end.
  return `(?i)^(?:${patterns.join("|")})/*$`;
}

export function compilePageRedirects(source: string): string[] {
  return source
    .split(/\r?\n/)
    .filter((line) => line.trim() && !line.trim().startsWith("#"))
    .map((line) => {
      const [from, to, status, ...extra] = line.trim().split(/\s+/);
      // ponytail: exact legacy paths only; add patterns when redirects need them.
      if (
        extra.length ||
        !/^\/[\w/-]+$/.test(from) ||
        !/^(?:https:\/\/[\w.-]+)?\/[\w/-]*$/.test(to) ||
        !["301", "308"].includes(status)
      ) {
        throw new Error(`Unsupported hosting redirect: ${line}`);
      }
      return `redir ${from} ${to}{legacy_query} ${status}`;
    });
}
