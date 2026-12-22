function hasControlCharacter(value: string): boolean {
  for (let index = 0; index < value.length; index++) {
    const code = value.charCodeAt(index);
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
}

export function isValidUploadKey(key: string, prefix: string): boolean {
  if (!prefix.endsWith("/") || !key.startsWith(prefix) || key.length === prefix.length)
    return false;
  const relative = key.slice(prefix.length);
  if (relative.includes("\\") || hasControlCharacter(relative)) return false;
  return relative
    .split("/")
    .every((segment) => segment.length > 0 && segment !== "." && segment !== "..");
}
