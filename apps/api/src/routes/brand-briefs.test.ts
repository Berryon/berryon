import { Readable } from "node:stream";
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MAX_BRAND_MANUAL_BYTES } from "../lib/brand-kit-pdf-parser";
import { getUploadRelay } from "../lib/upload-relay";
import app from "./brand-briefs";

const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  access: vi.fn(),
  blocked: vi.fn(),
  limit: vi.fn(),
  parse: vi.fn(),
  charge: vi.fn(),
}));
vi.mock("../lib/mock-session", () => ({ getSessionOrMock: mocks.session }));
vi.mock("../lib/rate-limit", () => ({ checkRateLimit: mocks.limit }));
vi.mock("./ai-images/helpers", () => ({ verifyProjectAccess: mocks.access }));
vi.mock("../lib/agent-run-billing", () => ({
  isAgentRunBalanceBlocked: mocks.blocked,
  chargeBrandManualExtraction: mocks.charge,
}));
vi.mock("../lib/byok-store", () => ({ getByokOverridesForUser: async () => ({}) }));
vi.mock("../lib/brand-kit-pdf-parser", async (original) => ({
  ...(await original<typeof import("../lib/brand-kit-pdf-parser")>()),
  parseBrandManualBytes: mocks.parse,
}));

const projectId = crypto.randomUUID();
const uploadKey = `users/alice/brand-manuals/${crypto.randomUUID()}.pdf`;
const bytes = Buffer.from("%PDF-original");
const file = new File([bytes], "manual.pdf", { type: "application/pdf" });
const prepare = (fileSize: number) =>
  app.request("/manual-upload", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ fileSize }),
  });
function parse(source: Record<string, string | File>) {
  const body = new FormData();
  body.set("locale", "en");
  body.set("projectId", projectId);
  for (const [name, value] of Object.entries(source)) body.set(name, value);
  return app.request("/parse-manual", { method: "POST", body });
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.session.mockResolvedValue({ user: { id: "alice" } });
  mocks.access.mockResolvedValue({});
  mocks.blocked.mockResolvedValue(false);
  mocks.limit.mockReturnValue({ limited: false });
  mocks.parse.mockImplementation(async (_bytes, _locale, bill) => {
    await bill("model", "usage");
    return { parsed: true };
  });
  for (const [key, value] of Object.entries({
    ENDPOINT: "https://uploads.test",
    BUCKET: "relay",
    REGION: "us-east-1",
    ACCESS_KEY_ID: "id",
    SECRET_ACCESS_KEY: "secret",
    AUDIENCE: "all",
  }))
    vi.stubEnv(`UPLOAD_RELAY_${key}`, value);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

it("issues only session-scoped PDF targets within the size and rate limits", async () => {
  for (const size of [0, -1, 1.5, MAX_BRAND_MANUAL_BYTES + 1])
    expect((await prepare(size)).status).toBe(400);
  const { data } = (await (await prepare(MAX_BRAND_MANUAL_BYTES)).json()) as {
    data: { uploadKey: string; relayUrl: string };
  };
  expect(data.uploadKey).toMatch(/^users\/alice\/brand-manuals\/[a-f0-9-]{36}\.pdf$/);
  const url = new URL(data.relayUrl);
  expect(url.pathname).toBe(`/uploads/${data.uploadKey}`);
  expect(url.searchParams.get("X-Amz-SignedHeaders")).toBe("content-length;content-type;host");
  mocks.session.mockResolvedValueOnce(null);
  expect((await prepare(1)).status).toBe(401);
  mocks.limit.mockReturnValue({ limited: true, resetMs: 5000 });
  expect((await prepare(1)).status).toBe(429);
  expect(mocks.limit).toHaveBeenCalledWith("brand-manual-upload:alice", expect.anything());
});

it("keeps the multipart path without relay configuration", async () => {
  for (const key of Object.keys(process.env))
    if (key.startsWith("UPLOAD_RELAY_")) vi.stubEnv(key, undefined);
  expect(await (await prepare(1)).json()).toEqual({ success: true, data: {} });
  expect((await parse({ file })).status).toBe(200);
  expect(mocks.parse).toHaveBeenCalledWith(new Uint8Array(bytes), "en", expect.any(Function), {});
  expect(mocks.charge).toHaveBeenCalledOnce();
});

it("rejects ambiguous, foreign and malformed inputs without touching relay storage", async () => {
  const send = vi.spyOn(getUploadRelay()!.read, "send").mockRejectedValue(new Error());
  const invalid: Record<string, string | File>[] = [
    {},
    { file, uploadKey },
    { file: "text" },
    { file, uploadKey: "" },
    ...[
      "",
      uploadKey.replace("alice", "alice2"),
      uploadKey.replace("manuals/", "manuals/../"),
      uploadKey.replace("manuals/", "manuals/a/"),
      uploadKey.replace(".pdf", ".png"),
      `${uploadKey}\n`,
      "users/alice/brand-manuals/bad.pdf",
    ].map((uploadKey) => ({ uploadKey })),
  ];
  for (const source of invalid) {
    expect((await parse(source)).status).toBe(400);
  }
  expect(send).not.toHaveBeenCalled();
  expect(mocks.parse).not.toHaveBeenCalled();
});

it("checks session, rate, project and balance before any relay read", async () => {
  const send = vi.spyOn(getUploadRelay()!.read, "send").mockImplementation(async () => ({}));
  mocks.session.mockResolvedValueOnce(null);
  expect((await parse({ uploadKey })).status).toBe(401);
  mocks.limit.mockReturnValueOnce({ limited: true, resetMs: 1 });
  expect((await parse({ uploadKey })).status).toBe(429);
  mocks.access.mockResolvedValueOnce({ error: new Response(null, { status: 403 }) });
  expect((await parse({ uploadKey })).status).toBe(403);
  mocks.blocked.mockResolvedValueOnce(true);
  expect((await parse({ uploadKey })).status).toBe(402);
  expect(send.mock.calls.map(([command]) => command.constructor.name)).toEqual([
    "DeleteObjectCommand",
    "DeleteObjectCommand",
  ]);
  expect(mocks.parse).not.toHaveBeenCalled();
  expect(mocks.charge).not.toHaveBeenCalled();
});

it.each(["success", "absent", "oversize", "read error", "parse error", "delete error"])(
  "cleans up the PDF and bills only the extraction on %s",
  async (scenario) => {
    const send = vi.spyOn(getUploadRelay()!.read, "send").mockImplementation(async (command) => {
      if (command instanceof HeadObjectCommand) {
        if (scenario === "absent") throw { $metadata: { httpStatusCode: 404 } };
        return {
          ContentLength: scenario === "oversize" ? MAX_BRAND_MANUAL_BYTES + 1 : bytes.length,
        };
      }
      if (command instanceof GetObjectCommand && scenario !== "read error")
        return { Body: Readable.from([bytes]) };
      if (command instanceof DeleteObjectCommand && scenario !== "delete error") return {};
      throw new Error("storage unavailable");
    });
    if (scenario === "parse error")
      mocks.parse.mockImplementationOnce(async (_bytes, _locale, bill) => {
        await bill("model", "usage");
        throw new Error("Invalid extraction");
      });
    const result = await parse({ uploadKey });
    expect(send.mock.calls.at(-1)?.[0]).toBeInstanceOf(DeleteObjectCommand);
    for (const [command] of send.mock.calls)
      expect(command.input).toMatchObject({ Key: `uploads/${uploadKey}` });
    if (["absent", "oversize", "read error"].includes(scenario)) {
      expect(result.status).toBe(400);
      expect(await result.json()).toMatchObject({ error: { code: "BRAND_MANUAL_UPLOAD_MISSING" } });
      expect(send).toHaveBeenCalledTimes(scenario === "read error" ? 3 : 2);
    } else expect(result.status).toBe(scenario === "parse error" ? 500 : 200);
    const parsed = ["success", "delete error", "parse error"].includes(scenario);
    expect(mocks.parse).toHaveBeenCalledTimes(Number(parsed));
    expect(mocks.charge).toHaveBeenCalledTimes(Number(parsed));
    if (parsed) {
      expect(mocks.parse).toHaveBeenCalledWith(bytes, "en", expect.any(Function), {});
      expect(mocks.charge).toHaveBeenCalledWith({
        userId: "alice",
        identity: "model",
        usage: "usage",
        projectId,
      });
    }
  },
);
