import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { creditRecords, mediaUploads, user } from "../../db/schema";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import { createTestUser } from "../../test/setup";

const { generateText } = vi.hoisted(() => ({ generateText: vi.fn() }));
let sessionUserId: string | null = null;

vi.mock("ai", () => ({ generateText }));
vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: vi.fn(async () =>
    sessionUserId
      ? { user: { id: sessionUserId, name: "Test User", email: `${sessionUserId}@example.com` } }
      : null,
  ),
}));
vi.mock("../agent/mastra-model", () => ({
  createMastraModel: vi.fn(() => ({ model: {} })),
}));

import marketingToolsRoute from ".";

function createTestApp() {
  const services = createMockServices();
  const app = new Hono();
  app.use(
    "*",
    servicesMiddleware({ aiService: services.aiService, r2Service: services.r2Service }),
  );
  app.route("/marketing-tools", marketingToolsRoute);
  return { app, ...services };
}

function post(app: Hono, imageUrl: string) {
  return app.request("/marketing-tools/image-to-prompt", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ imageUrl }),
  });
}

async function signedInUpload(r2Service: ReturnType<typeof createMockServices>["r2Service"]) {
  const id = `image-to-prompt-${randomUUID()}`;
  sessionUserId = id;
  const today = new Date().toISOString().slice(0, 10);
  await createTestUser({
    id,
    credits: 1,
    dailyBalance: 1,
    permanentBalance: 0,
    dailyGrantedAt: today,
  });
  const key = `users/${id}/marketing-tools/uploads/source.png`;
  await getDb()
    .insert(mediaUploads)
    .values({
      userId: id,
      purpose: "marketing",
      r2Key: key,
      stagingKey: `staging/${randomUUID()}`,
      filename: "source.png",
      mimeType: "image/png",
      declaredSize: 1024,
      fileSize: 1024,
      width: 16,
      height: 16,
      confirmedAt: new Date(),
    });
  r2Service.setHeadSize(key, 1024);
  return `https://img.berryon.art/${key}`;
}

const validXml = `<analysis><observed><subject>red sneaker</subject><environment>white studio</environment><composition>centered product shot</composition><lighting>softbox light</lighting><palette>red and white</palette></observed><inferred><mood>clean</mood><style>commercial photography</style><technical>estimated short-telephoto perspective</technical></inferred><prompt>Studio product photograph of a red sneaker on white.</prompt></analysis>`;

describe("image-to-prompt route", () => {
  it("discovers the mounted route and requires authentication", async () => {
    sessionUserId = null;
    const { app } = createTestApp();
    expect(
      (await post(app, "https://img.berryon.art/users/a/marketing-tools/uploads/a.png")).status,
    ).toBe(401);
  });

  it("rejects URLs that are not the signed-in user's confirmed marketing upload", async () => {
    const { app, r2Service } = createTestApp();
    await signedInUpload(r2Service);
    const res = await post(
      app,
      "https://img.berryon.art/users/someone-else/marketing-tools/uploads/a.png",
    );
    expect(res.status).toBe(400);
    expect(generateText).not.toHaveBeenCalled();
  });

  it("returns analysis and debits one credit only after valid provider output", async () => {
    const { app, r2Service } = createTestApp();
    const imageUrl = await signedInUpload(r2Service);
    generateText.mockResolvedValueOnce({ text: validXml });

    const res = await post(app, imageUrl);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      success: true,
      data: { analysis: { observed: { subject: "red sneaker" }, prompt: expect.any(String) } },
    });
    expect(generateText).toHaveBeenCalledWith(
      expect.objectContaining({ maxOutputTokens: 1600, maxRetries: 0 }),
    );
    const [account] = await getDb().select().from(user).where(eq(user.id, sessionUserId!));
    expect(account?.credits).toBe(0);
    const records = await getDb()
      .select()
      .from(creditRecords)
      .where(eq(creditRecords.userId, sessionUserId!));
    expect(records.some((record) => record.type === "generation" && record.amount === -1)).toBe(
      true,
    );
  });

  it.each([
    ["provider fails", () => Promise.reject(new Error("provider unavailable"))],
    ["provider returns invalid XML", () => Promise.resolve({ text: "not structured output" })],
  ])("does not debit when the %s", async (_case, providerResult) => {
    const { app, r2Service } = createTestApp();
    const imageUrl = await signedInUpload(r2Service);
    generateText.mockImplementationOnce(providerResult);

    expect((await post(app, imageUrl)).status).toBe(502);
    const [account] = await getDb().select().from(user).where(eq(user.id, sessionUserId!));
    expect(account?.credits).toBe(1);
    const records = await getDb()
      .select()
      .from(creditRecords)
      .where(eq(creditRecords.userId, sessionUserId!));
    expect(records).toHaveLength(0);
  });
});
