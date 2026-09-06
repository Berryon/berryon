import { randomUUID } from "node:crypto";
import { type GenerationTaskSummary, quoteFixedOperationCredits } from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { creditRecords, generationDispatchOutbox, generationTasks } from "../../db/schema";
import { servicesMiddleware } from "../../middleware/services";
import { createMockServices } from "../../test/mocks";
import { createTestProject, createTestUser } from "../../test/setup";

let userId = "";
let executionEngine: "cloudflare_workflow" | "legacy_worker" = "cloudflare_workflow";
vi.mock("../../lib/mock-session", () => ({
  getSessionOrMock: async () => ({ user: { id: userId } }),
}));
vi.mock("../../lib/generation-execution-engine", async (original) => ({
  ...(await original<typeof import("../../lib/generation-execution-engine")>()),
  getGenerationExecutionEngine: () => executionEngine,
}));
vi.mock("../../lib/r2", async (original) => ({
  ...(await original<typeof import("../../lib/r2")>()),
  uploadToR2: async ({ key }: { key: string }) => ({ key, url: `https://img.berryon.art/${key}` }),
}));
import inpaintRoute from "./inpaint";

let IMAGE = "";

describe("queued Inpaint", () => {
  beforeEach(async () => {
    executionEngine = "cloudflare_workflow";
    IMAGE = `data:image/png;base64,${(
      await sharp({ create: { width: 2, height: 2, channels: 3, background: "white" } })
        .png()
        .toBuffer()
    ).toString("base64")}`;
    userId = (await createTestUser({ credits: 1000 })).id;
  });

  it.each(["cloudflare_workflow", "legacy_worker"] as const)(
    "stages native masks and replays one APIMart task and reservation on %s",
    async (engine) => {
      executionEngine = engine;
      const project = await createTestProject(userId);
      const services = createMockServices();
      const app = new Hono().use("*", servicesMiddleware(services)).route("/inpaint", inpaintRoute);
      const idempotencyKey = randomUUID();
      const request = () =>
        app.request("/inpaint", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
          body: JSON.stringify({
            projectId: project.id,
            imageData: IMAGE,
            maskData: IMAGE,
            prompt: "red hat",
          }),
        });
      const response = await request();
      expect(response.status).toBe(201);
      const { data } = (await response.json()) as { data: { task: GenerationTaskSummary } };
      expect(data.task).toMatchObject({
        executionEngine: engine,
        type: "image_generate",
        provider: "apimart",
        providerModel: "gpt-image-2-official",
        creditsReserved: quoteFixedOperationCredits("image-edit").finalCredits,
        creditsReservationStatus: "reserved",
      });
      expect(
        ((await (await request()).json()) as { data: { task: GenerationTaskSummary } }).data.task
          .id,
      ).toBe(data.task.id);
      expect(services.aiService.getInpaintCalls()).toHaveLength(0);
      const db = getDb();
      const tasks = await db
        .select()
        .from(generationTasks)
        .where(eq(generationTasks.userId, userId));
      expect(tasks).toHaveLength(1);
      expect(tasks[0].requestPayload).toMatchObject({
        operation: "inpaint",
        payload: {
          imageData: expect.stringMatching(/^https:/),
          maskData: expect.stringMatching(/^https:/),
        },
      });
      expect(
        await db
          .select()
          .from(generationDispatchOutbox)
          .where(eq(generationDispatchOutbox.taskId, data.task.id)),
      ).toHaveLength(engine === "cloudflare_workflow" ? 1 : 0);
      const records = await db.select().from(creditRecords).where(eq(creditRecords.userId, userId));
      expect(records.filter((row) => row.type === "inpaint")).toHaveLength(1);
    },
  );

  it("rejects an invalid mask before reserving credits", async () => {
    const project = await createTestProject(userId);
    const app = new Hono()
      .use("*", servicesMiddleware(createMockServices()))
      .route("/inpaint", inpaintRoute);
    const response = await app.request("/inpaint", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": randomUUID() },
      body: JSON.stringify({
        projectId: project.id,
        imageData: IMAGE,
        maskData: "not-an-image",
        prompt: "red hat",
      }),
    });
    expect(response.status).toBe(400);
    expect(
      await getDb().select().from(generationTasks).where(eq(generationTasks.userId, userId)),
    ).toHaveLength(0);
  });
});
