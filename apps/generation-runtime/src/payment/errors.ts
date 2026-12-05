export class PaymentNotificationExplicitRejectionError extends Error {
  readonly kind = "explicit_rejection" as const;

  constructor(
    readonly reason: "http" | "feishu_code",
    readonly code: number,
  ) {
    super("Feishu payment notification was explicitly rejected");
    this.name = "PaymentNotificationExplicitRejectionError";
  }
}

export class PaymentNotificationTransportAmbiguityError extends Error {
  readonly kind = "transport_ambiguity" as const;

  constructor(readonly reason = "transport_ambiguity") {
    super(`Feishu payment notification transport outcome is unknown (${reason})`);
    this.name = "PaymentNotificationTransportAmbiguityError";
  }
}

export class PaymentNotificationConfigurationError extends Error {
  readonly kind = "configuration" as const;

  constructor() {
    super("Feishu payment notification configuration is invalid");
    this.name = "PaymentNotificationConfigurationError";
  }
}

export class PaymentNotificationPayloadError extends Error {
  readonly kind = "payload" as const;

  constructor() {
    super("Payment notification payload is invalid");
    this.name = "PaymentNotificationPayloadError";
  }
}

export class PaymentNotificationStateError extends Error {
  readonly kind = "state" as const;

  constructor(readonly code: string) {
    super("Payment notification state transition was not accepted");
    this.name = "PaymentNotificationStateError";
  }
}

export type PaymentNotificationErrorClass =
  | { kind: "explicit_rejection"; code: number }
  | { kind: "transport_ambiguity"; code: string }
  | { kind: "configuration"; code: "invalid_configuration" }
  | { kind: "payload"; code: "invalid_payload" }
  | { kind: "state"; code: string };

export function classifyPaymentNotificationError(error: unknown): PaymentNotificationErrorClass {
  if (error instanceof PaymentNotificationExplicitRejectionError) {
    return { kind: error.kind, code: error.code };
  }
  if (error instanceof PaymentNotificationTransportAmbiguityError) {
    return { kind: error.kind, code: error.reason };
  }
  if (error instanceof PaymentNotificationConfigurationError) {
    return { kind: error.kind, code: "invalid_configuration" };
  }
  if (error instanceof PaymentNotificationPayloadError) {
    return { kind: error.kind, code: "invalid_payload" };
  }
  if (error instanceof PaymentNotificationStateError) {
    return { kind: error.kind, code: error.code };
  }
  if (error instanceof Error) {
    const reason = error.message.match(/transport outcome is unknown \(([a-z_]+)\)/);
    if (reason) return { kind: "transport_ambiguity", code: reason[1] };
  }
  return { kind: "transport_ambiguity", code: "transport_ambiguity" };
}
