import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers";
import type { RuntimeEnv } from "../runtime-env";
import type { GenerationWorkflowPorts, WorkflowOutcome } from "./contracts";
import { withWorkflowErrorReporting } from "./error-reporting";
import { createObservedWorkflowStep, observeWorkflowRun } from "./observability";
import { type GenerationWorkflowParams, parseGenerationWorkflowParams } from "./payload";
import { createGenerationWorkflowPorts } from "./ports";
import { runGenerationWorkflow } from "./run";

export class GenerationWorkflow extends WorkflowEntrypoint<RuntimeEnv, GenerationWorkflowParams> {
  private readonly ports: GenerationWorkflowPorts;

  constructor(ctx: ExecutionContext, env: RuntimeEnv) {
    super(ctx, env);
    this.ports = createGenerationWorkflowPorts(env);
  }

  override async run(
    event: WorkflowEvent<GenerationWorkflowParams>,
    step: WorkflowStep,
  ): Promise<WorkflowOutcome> {
    const observedStep = createObservedWorkflowStep(step, {
      taskId: event.payload.taskId,
      instanceId: event.instanceId,
    });
    return observeWorkflowRun(
      {
        taskId: event.payload.taskId,
        instanceId: event.instanceId,
      },
      () =>
        withWorkflowErrorReporting(
          observedStep,
          this.env.SENTRY_DSN,
          event.payload.taskId,
          (reportingStep) =>
            runGenerationWorkflow(
              event.payload,
              event.instanceId,
              reportingStep,
              this.ports,
              parseGenerationWorkflowParams,
            ),
        ),
    );
  }
}
