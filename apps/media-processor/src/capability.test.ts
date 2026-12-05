import { describe, expect, it } from "vitest";

import { createBridgeCapability, verifyBridgeCapability } from "./capability.js";

const secret = "offline-test-bridge-secret";
const resultKey = "generation-results/task-1/attempt-1/0";

describe("R2 bridge capabilities", () => {
  it("signs a capability and verifies it for the bound result key", async () => {
    const token = await createBridgeCapability(secret, resultKey, 2_000);

    expect(token.split(".")).toHaveLength(3);
    await expect(verifyBridgeCapability(secret, token, resultKey, 1_999)).resolves.toBe(true);
  });

  it("rejects an expired capability and a capability bound to another key", async () => {
    const token = await createBridgeCapability(secret, resultKey, 2_000);

    await expect(verifyBridgeCapability(secret, token, resultKey, 2_001)).resolves.toBe(false);
    await expect(
      verifyBridgeCapability(secret, token, "generation-results/task-2/attempt-1/0", 1_999),
    ).resolves.toBe(false);
  });

  it("rejects signature and secret tampering", async () => {
    const token = await createBridgeCapability(secret, resultKey, 2_000);
    const [encodedKey, expiry, signature] = token.split(".");
    const alteredSignature = `${signature[0] === "A" ? "B" : "A"}${signature.slice(1)}`;

    await expect(
      verifyBridgeCapability(
        secret,
        `${encodedKey}.${expiry}.${alteredSignature}`,
        resultKey,
        1_999,
      ),
    ).resolves.toBe(false);
    await expect(
      verifyBridgeCapability("another-offline-secret", token, resultKey, 1_999),
    ).resolves.toBe(false);
  });

  it("rejects a secret that is too short to be used as a bridge credential", async () => {
    await expect(createBridgeCapability("too-short", resultKey, 2_000)).rejects.toThrow(
      "too short",
    );
  });
});
