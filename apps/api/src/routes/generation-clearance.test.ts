import { Hono } from "hono";
import { beforeEach, expect, it, vi } from "vitest";
import { grantGenerationClearance } from "../lib/generation-clearance-service";
import { requireGenerationClearance } from "../middleware/generation-clearance";
import { createTestUser } from "../test/setup";
import status from "./generation-clearance";

const session = vi.hoisted(() => vi.fn());
vi.mock("../lib/mock-session", () => ({ getSessionOrMock: session }));
const owner = "clearance-status";
const app = new Hono()
  .route("/status", status)
  .use("/generate", requireGenerationClearance("app"))
  .post("/generate", (c) => c.text("accepted"));

beforeEach(() => {
  session.mockReturnValue({ user: { id: owner }, session: { id: "session-1" } });
});

it("returns the exemption reason and passes an exempt generation without a ticket", async () => {
  await createTestUser({ id: owner, planTier: "pro", subscriptionStatus: "active" });
  const response = await app.request("/status");
  expect(await response.json()).toMatchObject({
    data: { exempt: true, reason: "paid", active: false, expiresAt: null },
  });
  expect((await app.request("/generate", { method: "POST" })).status).toBe(200);
});

it("reports the ticket status for the requesting free session", async () => {
  await createTestUser({ id: owner });
  const expiresAt = await grantGenerationClearance({ userId: owner, sessionId: "session-1" });
  expect(await (await app.request("/status")).json()).toMatchObject({
    data: {
      exempt: false,
      reason: "new_account",
      active: true,
      expiresAt: expiresAt.toISOString(),
    },
  });
  session.mockReturnValue({ user: { id: owner }, session: { id: "session-2" } });
  expect(await (await app.request("/status")).json()).toMatchObject({
    data: { exempt: false, active: false, expiresAt: null },
  });
});
