export function localDesignEvalFaultEnabled() {
  return process.env.NODE_ENV === "development" && process.env.DESIGN_EVAL_FAULT === "1";
}

export function usesDesignEvalFault(userId: string) {
  if (process.env.NODE_ENV !== "development" || !userId.startsWith("design-eval-fault-"))
    return false;
  if (!localDesignEvalFaultEnabled()) throw new Error("Local design eval failure injection is off");
  return true;
}
