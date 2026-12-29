import { EventEmitter } from "node:events";
import type { ClientRequest } from "electron";
import { expect, it, vi } from "vitest";
import { createAccountFetch, resolveAccountProxy } from "./account-network";

function setup(credentials?: { username: string; password: string }) {
  const request = Object.assign(new EventEmitter(), {
    setHeader: vi.fn(),
    end: vi.fn(),
    abort: vi.fn(),
  });
  const open = vi.fn(() => request as unknown as ClientRequest);
  const controller = new AbortController();
  const reply = createAccountFetch(open, credentials)("https://api.test/me", {
    method: "POST",
    headers: { Authorization: "Bearer abc" },
    body: "{}",
    signal: controller.signal,
  });
  const respond = (statusCode: number) => {
    const response = Object.assign(new EventEmitter(), { statusCode });
    request.emit("response", response);
    return response;
  };
  return { request, open, controller, reply, respond };
}

it("follows the proxy setting", () => {
  expect(resolveAccountProxy({ proxyMode: "system" }).config).toEqual({ mode: "system" });
  expect(resolveAccountProxy({ proxyMode: "direct" }).config).toEqual({ mode: "direct" });
  expect(resolveAccountProxy({ proxyMode: "custom" }).config).toEqual({ mode: "direct" });
  expect(
    resolveAccountProxy({
      proxyMode: "custom",
      customProxyUrl: "http://me:p%40ss@proxy.test:8080",
    }),
  ).toEqual({
    config: { mode: "fixed_servers", proxyRules: "http://proxy.test:8080" },
    credentials: { username: "me", password: "p@ss" },
  });
  expect(
    resolveAccountProxy({ proxyMode: "custom", customProxyUrl: "socks5h://127.0.0.1:1080" }).config,
  ).toEqual({ mode: "fixed_servers", proxyRules: "socks5://127.0.0.1:1080" });
});

it("sends the request without following redirects and collects the reply", async () => {
  const { request, open, reply, respond } = setup();
  expect(open).toHaveBeenCalledWith(
    expect.objectContaining({ method: "POST", redirect: "error", cache: "no-store" }),
  );
  expect(request.setHeader).toHaveBeenCalledWith("Authorization", "Bearer abc");
  expect(request.end).toHaveBeenCalledWith("{}");
  const response = respond(200);
  response.emit("data", Buffer.from("o"));
  response.emit("data", Buffer.from("k"));
  response.emit("end");
  expect(await reply).toEqual({ status: 200, body: "ok" });
});

it("answers a proxy login once and never a server login", () => {
  const { request, reply } = setup({ username: "me", password: "pass" });
  reply.catch(() => undefined);
  const answer = vi.fn();
  request.emit("login", { isProxy: false }, answer);
  request.emit("login", { isProxy: true }, answer);
  request.emit("login", { isProxy: true }, answer);
  expect(answer.mock.calls).toEqual([[], ["me", "pass"], []]);
});

it("fails on errors, cancellation and oversized replies", async () => {
  const failed = setup();
  failed.request.emit("error", new Error("Bearer abc"));
  await expect(failed.reply).rejects.toThrow("Request failed");

  const cancelled = setup();
  cancelled.controller.abort();
  await expect(cancelled.reply).rejects.toThrow("Request cancelled");
  expect(cancelled.request.abort).toHaveBeenCalled();

  const large = setup();
  large.respond(200).emit("data", Buffer.alloc(1024 * 1024 + 1));
  await expect(large.reply).rejects.toThrow("Request failed");
  expect(large.request.abort).toHaveBeenCalled();
});
