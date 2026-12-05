import {
  GENERATION_WORKFLOW_SCHEMA_VERSION,
  type GenerationWorkflowParams,
} from "../workflow/payload";

export type WorkflowInstanceStatus = Record<string, unknown>;

export interface WorkflowInstanceLike {
  id: string;
  status(): Promise<WorkflowInstanceStatus>;
  restart?(): Promise<void>;
}

export interface GenerationWorkflowBindingLike {
  create(options: { id: string; params: GenerationWorkflowParams }): Promise<WorkflowInstanceLike>;
  get(id: string): Promise<WorkflowInstanceLike>;
}

export type DispatchResult =
  | { kind: "created"; workflowInstanceId: string }
  | {
      kind: "duplicate";
      workflowInstanceId: string;
      existingStatus: WorkflowInstanceStatus;
    };

export async function dispatchGenerationWorkflow(
  binding: GenerationWorkflowBindingLike,
  taskId: string,
): Promise<DispatchResult> {
  const params: GenerationWorkflowParams = {
    taskId,
    schemaVersion: GENERATION_WORKFLOW_SCHEMA_VERSION,
  };

  try {
    const instance = await binding.create({ id: taskId, params });
    return { kind: "created", workflowInstanceId: instance.id };
  } catch (createError) {
    try {
      const existing = await binding.get(taskId);
      const existingStatus = await existing.status();
      return {
        kind: "duplicate",
        workflowInstanceId: existing.id,
        existingStatus,
      };
    } catch {
      throw createError;
    }
  }
}
