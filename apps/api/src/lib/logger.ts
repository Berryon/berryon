import { mkdirSync } from "node:fs";
import { join } from "node:path";
import pino, { type Logger, type LoggerOptions } from "pino";

const isTest = process.env.NODE_ENV === "test";
const isProduction = process.env.NODE_ENV === "production";
const logLevel = process.env.LOG_LEVEL ?? (isProduction ? "info" : "debug");
const localFileLoggingEnabled = !isTest && !isProduction && process.env.API_LOG_TO_FILE !== "0";
const apiLogDir = process.env.API_LOG_DIR ?? join(process.cwd(), "logs", "api");
const apiLogFilePath = join(apiLogDir, `${new Date().toISOString().slice(0, 10)}.jsonl`);

const loggerOptions: LoggerOptions = {
  name: "berryon-api",
  level: logLevel,
  enabled: !isTest || process.env.API_LOG_IN_TEST === "1",
  base: {
    service: "api",
    env: process.env.NODE_ENV ?? "development",
  },
  timestamp: pino.stdTimeFunctions.isoTime,
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "headers.authorization",
      "headers.cookie",
      "authorization",
      "cookie",
      "*.authorization",
      "*.cookie",
      "*.apiKey",
      "*.token",
      "*.password",
      "*.secret",
      "ANTHROPIC_API_KEY",
      "OPENAI_API_KEY",
      "STRIPE_SECRET_KEY",
      "RESEND_API_KEY",
    ],
    censor: "[redacted]",
  },
};

function buildLogger(): Logger {
  if (!localFileLoggingEnabled) {
    return pino(loggerOptions);
  }

  mkdirSync(apiLogDir, { recursive: true });
  return pino(
    loggerOptions,
    pino.multistream([
      { stream: pino.destination(1) },
      { stream: pino.destination({ dest: apiLogFilePath, sync: false, mkdir: true }) },
    ]),
  );
}

export const appLogger = buildLogger();

export function getApiLogFilePath(): string {
  return apiLogFilePath;
}
