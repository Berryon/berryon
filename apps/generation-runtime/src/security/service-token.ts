export interface TimingSafeSubtle {
  digest(algorithm: "SHA-256", data: BufferSource): Promise<ArrayBuffer>;
  timingSafeEqual(first: ArrayBuffer, second: ArrayBuffer): boolean;
}

export interface TimingSafeCrypto {
  subtle: TimingSafeSubtle;
}

function getWorkerCrypto(): TimingSafeCrypto {
  return { subtle: globalThis.crypto.subtle as unknown as TimingSafeSubtle };
}

export function extractBearerToken(header: string | null): string | null {
  if (!header) return null;

  const match = /^Bearer ([^\s]+)$/.exec(header.trim());
  return match?.[1] ?? null;
}

export async function verifyServiceToken(
  providedToken: string,
  expectedToken: string,
  cryptoImpl: TimingSafeCrypto = getWorkerCrypto(),
): Promise<boolean> {
  if (!providedToken || expectedToken.length < 32) return false;

  const encoder = new TextEncoder();
  const [providedHash, expectedHash] = await Promise.all([
    cryptoImpl.subtle.digest("SHA-256", encoder.encode(providedToken)),
    cryptoImpl.subtle.digest("SHA-256", encoder.encode(expectedToken)),
  ]);

  return cryptoImpl.subtle.timingSafeEqual(providedHash, expectedHash);
}
