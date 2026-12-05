const encoder = new TextEncoder();

function encodeBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function decodeBase64Url(value: string): Uint8Array {
  const padded = value
    .replaceAll("-", "+")
    .replaceAll("_", "/")
    .padEnd(value.length + ((4 - (value.length % 4)) % 4), "=");
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

async function importSecret(secret: string, usage: KeyUsage[]): Promise<CryptoKey> {
  if (secret.length < 16) throw new Error("R2_BRIDGE_SECRET is too short");
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    usage,
  );
}

export async function createBridgeCapability(
  secret: string,
  resultKey: string,
  expiresAt = Date.now() + 60_000,
): Promise<string> {
  const key = encodeBase64Url(encoder.encode(resultKey));
  const body = `${key}.${Math.trunc(expiresAt)}`;
  const signingKey = await importSecret(secret, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", signingKey, encoder.encode(body));
  return `${body}.${encodeBase64Url(new Uint8Array(signature))}`;
}

export async function verifyBridgeCapability(
  secret: string,
  token: string,
  resultKey: string,
  now = Date.now(),
): Promise<boolean> {
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [encodedKey, expiry, signature] = parts;
  const expiresAt = Number(expiry);
  if (!Number.isSafeInteger(expiresAt) || expiresAt < now) return false;

  let decodedKey: string;
  let signatureBytes: Uint8Array;
  try {
    decodedKey = new TextDecoder().decode(decodeBase64Url(encodedKey));
    signatureBytes = decodeBase64Url(signature);
  } catch {
    return false;
  }
  if (decodedKey !== resultKey) return false;

  const signingKey = await importSecret(secret, ["verify"]);
  return crypto.subtle.verify(
    "HMAC",
    signingKey,
    Uint8Array.from(signatureBytes).buffer,
    encoder.encode(`${encodedKey}.${expiry}`),
  );
}
