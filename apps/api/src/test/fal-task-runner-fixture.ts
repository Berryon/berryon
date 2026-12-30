import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "../db";
import { balanceLedger, generationTasks } from "../db/schema";
import { createFalTaskRunner } from "../lib/fal-task-runner";
import { GenerationTaskRepository } from "../lib/generation-task-repository";
import { MockAIService, MockR2Service } from "./mocks";
import { createTestProject, createTestUser } from "./setup";

export async function setupFalTaskRunner(
  type: "image_generate" | "video_generate" | "video_edit" = "image_generate",
  numberOfImages = 1,
  provider = "fal",
) {
  const user = await createTestUser({ balanceMicroUsd: 0 });
  const project = await createTestProject(user.id);
  const id = randomUUID();
  const model = type === "image_generate" ? "nano-banana-2" : "happy-horse";
  await db.insert(generationTasks).values({
    id,
    userId: user.id,
    projectId: project.id,
    type,
    provider,
    providerModel: model,
    requestPayload: {
      projectId: project.id,
      prompt: "test",
      ...(type === "image_generate" ? { numberOfImages } : {}),
      model,
      ...(type === "video_edit"
        ? {
            videoUrl: "https://example.org/input.mp4",
            inputWidth: 1280,
            inputHeight: 720,
            inputDuration: 5,
            resolution: "720p",
          }
        : {}),
    },
    reservedMicroUsd: 50,
    reservationStatus: "reserved",
  });
  const aiService = new MockAIService();
  aiService.setProviderRequestId(randomUUID());
  const storage = new MockR2Service();
  const repository = new GenerationTaskRepository();
  const runner = () =>
    createFalTaskRunner({
      aiService,
      r2Service: storage,
      providerConcurrency: { fal: 1, apimart: 1 },
      logger: { log: () => {} },
    });
  let clock = Date.now();
  const claim = () => {
    clock += 61_000;
    return repository.claimNextQueuedTask({ staleAfterMs: 60_000, now: new Date(clock) });
  };
  const current = () => repository.getTaskById(id);
  const refunds = () => db.select().from(balanceLedger).where(eq(balanceLedger.userId, user.id));
  return { aiService, storage, runner, claim, current, refunds, repository };
}
