import { z } from "zod";

export const generationTaskStatusSchema = z.enum(["pending", "running", "done", "error"]);
export type GenerationTaskStatus = z.infer<typeof generationTaskStatusSchema>;

export const createBatchTasksSchema = z.object({
  projectId: z.string().uuid(),
  tasks: z
    .array(
      z.object({
        shapeId: z.string().min(1),
        prompt: z.string().min(1),
        aspectRatio: z.string().default("16:9"),
        referenceImages: z.array(z.string().min(1)).max(14).optional(),
      }),
    )
    .min(1)
    .max(50),
});

export type CreateBatchTasks = z.infer<typeof createBatchTasksSchema>;

export const queryGenerationTasksSchema = z.object({
  projectId: z.string().uuid(),
});

export type QueryGenerationTasks = z.infer<typeof queryGenerationTasksSchema>;
