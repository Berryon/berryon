function gcd(left: number, right: number): number {
  let a = Math.abs(left);
  let b = Math.abs(right);

  while (b !== 0) {
    const next = a % b;
    a = b;
    b = next;
  }

  return a;
}

export function normalizeAspectRatio(value: string): string {
  const parts = value.split(":");
  if (parts.length !== 2) return value;

  const width = Number(parts[0]);
  const height = Number(parts[1]);
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    return value;
  }

  const divisor = gcd(width, height);
  return `${width / divisor}:${height / divisor}`;
}
