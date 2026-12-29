import { afterEach, expect, it, vi } from "vitest";
import { signedInPage } from "./smoke-page.mjs";

afterEach(() => vi.unstubAllGlobals());
it("rejects titled login, blank and unauthorized pages", async () => {
  const location = { pathname: "/" };
  const document = { title: "Berryon", body: { innerText: "Sign in" }, querySelector: () => ({}) };
  const fetch = vi.fn(async () => Response.json({ user: { id: "local" } }));
  vi.stubGlobal("location", location);
  vi.stubGlobal("document", document);
  vi.stubGlobal("fetch", fetch);
  expect(await signedInPage()).toBe(false);
  location.pathname = "/app";
  document.body.innerText = " ";
  expect(await signedInPage()).toBe(false);
  document.body.innerText = "Projects";
  fetch.mockResolvedValueOnce(new Response("Forbidden", { status: 403 }));
  expect(await signedInPage()).toBe(false);
  expect(await signedInPage()).toBe(true);
});
