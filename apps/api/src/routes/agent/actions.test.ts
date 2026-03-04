/**
 * Agent Actions Tests
 * Tests for server-side executeGenerateImage
 */

import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { getDb } from "../../db";
import { MockGeminiAIService, MockR2Service } from "../../test/mocks";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";
import { executeGenerateImage } from "./actions";

describe("executeGenerateImage", () => {
  let testUser: { id: string };
  let testProject: { id: string };
  let aiService: MockGeminiAIService;
  let r2Service: MockR2Service;

  beforeEach(async () => {
    await cleanupDatabase();
    testUser = await createTestUser({ id: "test-user-id", credits: 1000 });
    testProject = await createTestProject(testUser.id);
    aiService = new MockGeminiAIService();
    r2Service = new MockR2Service();
  });

  it("should generate image, upload, and deduct credits", async () => {
    const result = await executeGenerateImage(
      { _type: "generate_image", prompt: "A cyberpunk city at night" },
      {
        aiService,
        r2Service,
        userId: testUser.id,
        projectId: testProject.id,
      },
    );

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.imageUrl).toContain("img.berryon.art");
    expect(result.imageId).toBeDefined();
    expect(result.width).toBe(1024);
    expect(result.height).toBe(1024);

    // Verify credits were deducted
    const database = getDb();
    const rows = (await database.execute(sql`
      SELECT credits FROM "user" WHERE id = ${testUser.id}
    `)) as unknown as Array<{ credits: number }>;
    expect(rows[0].credits).toBeLessThan(1000);

    // Verify ai_images record created
    const images = (await database.execute(sql`
      SELECT prompt, model, status FROM "ai_images"
      WHERE user_id = ${testUser.id}
    `)) as unknown as Array<{ prompt: string; model: string; status: string }>;
    expect(images).toHaveLength(1);
    expect(images[0].prompt).toBe("A cyberpunk city at night");
    expect(images[0].status).toBe("completed");
  });

  it("should return error when credits are insufficient", async () => {
    // Set user credits to 0
    const database = getDb();
    await database.execute(sql`
      UPDATE "user" SET credits = 0 WHERE id = ${testUser.id}
    `);

    const result = await executeGenerateImage(
      { _type: "generate_image", prompt: "test" },
      {
        aiService,
        r2Service,
        userId: testUser.id,
        projectId: testProject.id,
      },
    );

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error).toContain("Insufficient credits");

    // Verify no credits were deducted
    const rows = (await database.execute(sql`
      SELECT credits FROM "user" WHERE id = ${testUser.id}
    `)) as unknown as Array<{ credits: number }>;
    expect(rows[0].credits).toBe(0);
  });

  it("should return error when AI service is not configured", async () => {
    aiService.setConfigured(false);

    const result = await executeGenerateImage(
      { _type: "generate_image", prompt: "test" },
      {
        aiService,
        r2Service,
        userId: testUser.id,
        projectId: testProject.id,
      },
    );

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error).toContain("not configured");
  });

  it("should return error when generation fails and not deduct credits", async () => {
    aiService.setFailure(true, "GPU unavailable");

    const result = await executeGenerateImage(
      { _type: "generate_image", prompt: "test" },
      {
        aiService,
        r2Service,
        userId: testUser.id,
        projectId: testProject.id,
      },
    );

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error).toBe("GPU unavailable");

    // Verify no credits were deducted
    const database = getDb();
    const rows = (await database.execute(sql`
      SELECT credits FROM "user" WHERE id = ${testUser.id}
    `)) as unknown as Array<{ credits: number }>;
    expect(rows[0].credits).toBe(1000);
  });

  it("should return error when R2 upload fails and not deduct credits", async () => {
    r2Service.setFailure(true, "Storage unavailable");

    const result = await executeGenerateImage(
      { _type: "generate_image", prompt: "test" },
      {
        aiService,
        r2Service,
        userId: testUser.id,
        projectId: testProject.id,
      },
    );

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error).toContain("Failed to save");

    // Verify no credits were deducted
    const database = getDb();
    const rows = (await database.execute(sql`
      SELECT credits FROM "user" WHERE id = ${testUser.id}
    `)) as unknown as Array<{ credits: number }>;
    expect(rows[0].credits).toBe(1000);
  });

  it("should use specified aspect ratio", async () => {
    await executeGenerateImage(
      { _type: "generate_image", prompt: "test", aspectRatio: "16:9" },
      {
        aiService,
        r2Service,
        userId: testUser.id,
        projectId: testProject.id,
      },
    );

    const calls = aiService.getGenerateCalls();
    expect(calls).toHaveLength(1);
    expect(calls[0].aspectRatio).toBe("16:9");
  });
});
