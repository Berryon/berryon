import { eq } from "drizzle-orm";
import fc from "fast-check";
import { expect, it } from "vitest";
import { db } from "../db";
import { generationTasks, user } from "../db/schema";
import { createTestUser } from "../test/setup";
import { finalizeGenerationTaskSuccess } from "./generation-task-finalization";

it("charges a monotone fraction of the reservation and returns every remaining micro-USD", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.integer({ min: 0, max: Number.MAX_SAFE_INTEGER }),
      fc.integer({ min: 1, max: 4 }),
      async (reservedMicroUsd, n) => {
        let previous = 0;
        for (let k = 1; k <= n; k++) {
          // Start after reservation with no remaining spendable balance.
          const account = await createTestUser({ balanceMicroUsd: 0 });
          const [task] = await db
            .insert(generationTasks)
            .values({
              userId: account.id,
              type: "image_generate",
              status: "running",
              attemptCount: 1,
              provider: "fal",
              providerModel: "seedream-4.5",
              requestPayload: { prompt: "angles", model: "seedream-4.5", numberOfImages: n },
              reservedMicroUsd,
              reservationStatus: "reserved",
            })
            .returning();

          await finalizeGenerationTaskSuccess(
            { ...task, status: "running" },
            {
              durationMs: 10,
              images: Array.from({ length: k }, (_, i) => ({
                r2Key: `${task.id}/${i}.png`,
                r2Url: `https://img.berryon.ai/${task.id}/${i}.png`,
                width: 512,
                height: 512,
                fileSize: 100,
                mimeType: "image/png",
              })),
            },
          );

          const [row] = await db
            .select({
              charged: generationTasks.chargedMicroUsd,
              released: user.balanceMicroUsd,
              status: generationTasks.reservationStatus,
            })
            .from(generationTasks)
            .innerJoin(user, eq(user.id, generationTasks.userId))
            .where(eq(generationTasks.id, task.id));
          const { charged, released } = row;
          expect(row.status).toBe("consumed");
          if (charged === null) throw new Error("Missing final charge");
          expect(charged + released).toBe(reservedMicroUsd);
          expect(charged).toBeLessThanOrEqual(reservedMicroUsd);
          expect(charged).toBeGreaterThanOrEqual(previous);
          // The floor is the only integer with a non-negative remainder smaller than n.
          const remainder = BigInt(reservedMicroUsd) * BigInt(k) - BigInt(charged) * BigInt(n);
          expect(remainder).toBeGreaterThanOrEqual(0n);
          expect(remainder).toBeLessThan(BigInt(n));
          if (k === n) expect(released).toBe(0);
          previous = charged;
        }
      },
    ),
    {
      numRuns: 20,
      examples: [
        [48_000, 4],
        [24_000, 2],
        [10_000, 3],
        [1, 1],
        [0, 3],
        [Number.MAX_SAFE_INTEGER, 4],
      ],
    },
  );
});
