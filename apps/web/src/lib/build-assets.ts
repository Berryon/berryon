export function buildAssetFileName({ names }: { names: string[] }): string {
  // New URLs bypass immutable browser responses cached before anonymous route CSS loading.
  if (names.some((name) => name.endsWith(".css"))) {
    return "assets/[name]-cors-v1-[hash][extname]";
  }
  return "assets/[name]-[hash][extname]";
}
