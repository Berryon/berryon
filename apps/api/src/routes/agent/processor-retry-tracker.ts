export type ProcessorCorrectionSource = "protocol" | "question" | "image_output_count";

export interface ProcessorCorrectionRecord {
  stepIndex: number;
  code: string;
  processor: ProcessorCorrectionSource;
}

/**
 * Attributes output-processor corrections to the current step index and enforces a shared
 * run-level correction budget across protocol, question, and image-count processors.
 */
export class ProcessorRetryTracker {
  readonly records: ProcessorCorrectionRecord[] = [];
  private readonly getStepIndex: () => number;

  constructor(getStepIndex: () => number) {
    this.getStepIndex = getStepIndex;
  }

  get totalCount(): number {
    return this.records.length;
  }

  record(processor: ProcessorCorrectionSource, code: string): void {
    this.records.push({
      stepIndex: this.getStepIndex(),
      code,
      processor,
    });
  }

  codesForStep(stepIndex: number): string[] {
    return this.records.filter((entry) => entry.stepIndex === stepIndex).map((entry) => entry.code);
  }

  allCodes(): string[] {
    return this.records.map((entry) => entry.code);
  }

  lastCode(): string | undefined {
    return this.records.at(-1)?.code;
  }
}
