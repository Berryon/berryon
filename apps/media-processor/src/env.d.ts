declare global {
  interface Env {
    LOCAL_COMPOSITION_SESSION?: string;
    SENTRY_DSN?: string;
    R2_BRIDGE_SECRET: string;
  }
}

export {};
