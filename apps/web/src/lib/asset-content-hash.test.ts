import assert from "node:assert/strict";
import test from "node:test";
import { hashAssetContent } from "./asset-content-hash.ts";

const EMPTY_SHA256 = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
const ABC_SHA256 = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
const SHA256_HEX = /^[a-f0-9]{64}$/;

async function withCrypto<T>(replacement: unknown, run: () => Promise<T>): Promise<T> {
  const original = globalThis.crypto;
  Object.defineProperty(globalThis, "crypto", {
    value: replacement,
    configurable: true,
    writable: true,
  });
  try {
    return await run();
  } finally {
    Object.defineProperty(globalThis, "crypto", {
      value: original,
      configurable: true,
      writable: true,
    });
  }
}

test("hashes empty and known content as lowercase SHA-256 hex", async () => {
  assert.equal(await hashAssetContent(new Blob([])), EMPTY_SHA256);
  assert.equal(await hashAssetContent(new Blob(["abc"])), ABC_SHA256);
  assert.equal(await hashAssetContent(new Blob(["abc"], { type: "image/png" })), ABC_SHA256);
});

test("the result is always a 64 character lowercase hex string", async () => {
  const hash = await hashAssetContent(new Blob([new Uint8Array([0, 255, 12, 64])]));
  assert.match(hash ?? "", SHA256_HEX);
  assert.equal(hash, hash?.toLowerCase());
});

test("identical content hashes equally and different content differs", async () => {
  const first = await hashAssetContent(new Blob(["same-bytes"]));
  const second = await hashAssetContent(new Blob(["same-bytes"]));
  const other = await hashAssetContent(new Blob(["other-bytes"]));
  assert.equal(first, second);
  assert.notEqual(first, other);
});

test("returns null when crypto.subtle is unavailable instead of blocking uploads", async () => {
  assert.equal(await withCrypto(undefined, () => hashAssetContent(new Blob(["abc"]))), null);
  assert.equal(await withCrypto({}, () => hashAssetContent(new Blob(["abc"]))), null);
});

test("returns null when the digest throws or the blob cannot be read", async () => {
  const throwingDigest = {
    subtle: {
      digest: async () => {
        throw new Error("digest failed");
      },
    },
  };
  assert.equal(await withCrypto(throwingDigest, () => hashAssetContent(new Blob(["abc"]))), null);

  const unreadable = {
    arrayBuffer: async () => {
      throw new Error("read failed");
    },
  } as unknown as Blob;
  assert.equal(await hashAssetContent(unreadable), null);
});

test("restores the original crypto after the unavailable-subtle test", async () => {
  assert.equal(typeof globalThis.crypto?.subtle?.digest, "function");
  assert.equal(await hashAssetContent(new Blob(["abc"])), ABC_SHA256);
});
