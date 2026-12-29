import { afterEach, expect, it, vi } from "vitest";
import { accountPage, signedInPage, signInPage } from "./smoke-page.mjs";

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

it("needs the open sign-in screen and a working backend when an account is required", async () => {
  let button = null;
  const fetch = vi.fn(async () => Response.json({ cloudReady: false }));
  vi.stubGlobal("document", { querySelector: () => button });
  vi.stubGlobal("fetch", fetch);
  expect(await signInPage()).toBe(false);
  button = {};
  expect(await signInPage()).toBe(true);
  fetch.mockResolvedValueOnce(new Response("", { status: 500 }));
  expect(await signInPage()).toBe(false);
});

it("rejects a build whose account requirement or signed-out state is wrong", async () => {
  const state = { required: true, status: "signed_out", user: null, balanceMicroUsd: null };
  vi.stubGlobal("window", { berryonDesktop: { account: { getState: async () => state } } });
  expect(await accountPage(true)).toBe(true);
  expect(await accountPage(false)).toBe(false);
  state.status = "signed_in";
  expect(await accountPage(true)).toBe(false);
});
