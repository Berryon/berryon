import crypto from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";
import type { AccountFetch } from "../main/account-client";

const BASE = "/api/_cloud/desktop";

export const nodeFetch: AccountFetch = async (url, init) => {
  const response = await fetch(url, { ...init, redirect: "error" });
  return { status: response.status, body: await response.text() };
};

export interface FakeCloud {
  origin: string;
  tokens: Set<string>;
  requests: Array<{ route: string; headers: http.IncomingHttpHeaders }>;
  balanceMicroUsd: number;
  userId: string;
  failure: { status: number; code?: string } | null;
  approve(connectUrl: string): string;
  deny(connectUrl: string): string;
  hold(): () => void;
  close(): Promise<void>;
}

export async function startFakeCloud(port = 0): Promise<FakeCloud> {
  const codes = new Map<string, string>();
  let gate: Promise<void> | null = null;

  const callback = (connectUrl: string, result: Record<string, string>) => {
    const { searchParams } = new URL(connectUrl);
    const query = new URLSearchParams({ ...result, state: searchParams.get("state") ?? "" });
    return `http://127.0.0.1:${searchParams.get("port")}/callback?${query}`;
  };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", cloud.origin);
    if (url.pathname === "/desktop/connect") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(
        `<a id="continue" href="${cloud.approve(url.href).replaceAll("&", "&amp;")}">Continue</a> <a id="deny" href="${cloud.deny(url.href).replaceAll("&", "&amp;")}">Cancel</a>`,
      );
      return;
    }
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    const route = url.pathname.replace(BASE, "");
    cloud.requests.push({ route, headers: req.headers });
    await gate;
    const reply = (status: number, body: unknown) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(body));
    };
    const fail = (status: number, code?: string) =>
      reply(status, { success: false, error: { message: "Failed", code } });
    const user = {
      id: cloud.userId,
      name: "Test User",
      email: "test@example.com",
      image: null,
    };
    if (cloud.failure) return fail(cloud.failure.status, cloud.failure.code);
    if (route === "/token") {
      const { code, verifier } = JSON.parse(Buffer.concat(chunks).toString());
      const challenge = codes.get(code);
      codes.delete(code);
      if (
        !challenge ||
        crypto.createHash("sha256").update(verifier).digest("base64url") !== challenge
      )
        return fail(400, "INVALID_CODE");
      const token = `secret-${crypto.randomUUID()}`;
      cloud.tokens.add(token);
      return reply(200, { success: true, data: { token, user } });
    }
    const token = req.headers.authorization?.replace("Bearer ", "") ?? "";
    if (!cloud.tokens.has(token)) return fail(401, "DESKTOP_TOKEN_INVALID");
    if (route === "/sign-out") {
      cloud.tokens.delete(token);
      return reply(200, { success: true, data: {} });
    }
    if (route === "/me")
      return reply(200, { success: true, data: { user, balanceMicroUsd: cloud.balanceMicroUsd } });
    return fail(404, "NOT_FOUND");
  });
  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));

  const cloud: FakeCloud = {
    origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    tokens: new Set(),
    requests: [],
    balanceMicroUsd: 5_000_000,
    userId: "user-a",
    failure: null,
    approve(connectUrl) {
      const code = crypto.randomUUID();
      codes.set(code, new URL(connectUrl).searchParams.get("challenge") ?? "");
      return callback(connectUrl, { code });
    },
    deny: (connectUrl) => callback(connectUrl, { error: "denied" }),
    hold() {
      const held = Promise.withResolvers<void>();
      gate = held.promise;
      return () => {
        gate = null;
        held.resolve();
      };
    },
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
  return cloud;
}

if (import.meta.main) {
  const cloud = await startFakeCloud(Number(process.argv[2] ?? 0));
  console.log(cloud.origin);
}
