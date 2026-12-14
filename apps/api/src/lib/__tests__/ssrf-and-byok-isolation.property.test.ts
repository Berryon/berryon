import { isSafeExternalByokUrl } from "@repo/shared";
import fc from "fast-check";
import { afterEach, expect, it, vi } from "vitest";
import {
  assertSafeCustomBaseUrl,
  FlowLlmInvalidBaseUrlError,
  resolveFlowLlmTransport,
} from "../../routes/agent/flow-ai-llm";
import { resolveLlmProvider } from "../agent-model/llm-provider";
import { getByokOverridesForUser } from "../byok-store";
import { isSelfHostLocalMediaUrl } from "../resolve-upstream-media-url";

afterEach(() => {
  vi.unstubAllEnvs();
});

const byte = fc.integer({ min: 0, max: 255 });
const word = fc.integer({ min: 0, max: 65535 });
const ipv4 = fc.tuple(byte, byte, byte, byte);
const privateV4 = fc.oneof(
  fc.tuple(fc.constantFrom(0, 10, 127), byte, byte, byte),
  fc.tuple(fc.constant(100), fc.integer({ min: 64, max: 127 }), byte, byte),
  fc.tuple(fc.constant(169), fc.constant(254), byte, byte),
  fc.tuple(fc.constant(172), fc.integer({ min: 16, max: 31 }), byte, byte),
  fc.tuple(fc.constant(192), fc.constant(168), byte, byte),
  fc.tuple(fc.integer({ min: 224, max: 255 }), byte, byte, byte),
);

function expectInternal(host: string) {
  const url = `https://${host}/v1`;
  expect(isSelfHostLocalMediaUrl(url)).toBe(true);
  expect(() => assertSafeCustomBaseUrl(url)).toThrow(FlowLlmInvalidBaseUrlError);
  expect(isSafeExternalByokUrl(url)).toBe(false);
}

it("blocks private IPv4 (including octal/hex/short forms) and all mapped, NAT64, Teredo, SIIT, 6to4, discard, and site-local IPv6 literals across API and shared validators", () => {
  fc.assert(
    fc.property(privateV4, ipv4, (local, [a, b, c, d]) => {
      expectInternal(local.join("."));
      expectInternal(`0${local[0].toString(8)}.${local[1]}.${local[2]}.${local[3]}`);
      expectInternal(`${local[0]}.${(local[1] << 16) | (local[2] << 8) | local[3]}`);
      const address = local.reduce((n, octet) => n * 256 + octet, 0);
      expectInternal(String(address));
      expectInternal(`0x${address.toString(16)}`);
      const tail = `${(a * 256 + b).toString(16)}:${(c * 256 + d).toString(16)}`;
      expectInternal(`[::ffff:${[a, b, c, d].join(".")}]`);
      expectInternal(`[::FFFF:${tail}]`);
      expectInternal(`[::ffff:0:${[a, b, c, d].join(".")}]`);
      expectInternal(`[::${tail}]`);
      expectInternal(`[64:ff9b::${tail}]`);
      expectInternal(`[64:ff9b:1::${[a, b, c, d].join(".")}]`);
      expectInternal(`[100::${tail}]`);
      expectInternal(`[2001:0:${tail}::1]`);
      expectInternal(`[2001:db8:${tail}::1]`);
    }),
    { numRuns: 2000 },
  );
});

it("matches the IPv6 prefix boundaries for ULA, link-local, RFC 3879 site-local, multicast and 6to4 addresses", () => {
  const first = fc.oneof(
    fc.integer({ min: 0xfc00, max: 0xfdff }),
    fc.integer({ min: 0xfe80, max: 0xfebf }),
    fc.integer({ min: 0xfec0, max: 0xfeff }),
    fc.integer({ min: 0xff00, max: 0xffff }),
    fc.constant(0x2002),
  );
  fc.assert(
    fc.property(first, fc.array(word, { minLength: 7, maxLength: 7 }), (prefix, rest) => {
      expectInternal(`[${[prefix, ...rest].map((group) => group.toString(16)).join(":")}]`);
    }),
    { numRuns: 2000 },
  );
});

it("blocks credentials and normalized/multi-dot internal hostnames while preserving public endpoints", () => {
  const label = fc.stringMatching(/^[a-z][a-z0-9]{0,30}$/);
  const suffix = fc.constantFrom("", ".localhost", ".local", ".internal", ".localdomain", ".arpa");
  const trailingDots = fc.constantFrom(".", "..");
  expectInternal("REDIS.");
  expectInternal("localhost..");
  expectInternal("[::1]");
  fc.assert(
    fc.property(
      label,
      suffix,
      trailingDots,
      fc.string(),
      fc.string(),
      byte,
      (name, local, dots, username, password, last) => {
        expectInternal(`${name}${local}${dots}`.toUpperCase());
        const publicUrl = `https://${name}.example.com/v1`;
        expect(assertSafeCustomBaseUrl(publicUrl)).toBe(publicUrl);
        expect(isSelfHostLocalMediaUrl(publicUrl)).toBe(false);
        expect(isSafeExternalByokUrl(publicUrl)).toBe(true);
        const publicIp = `https://8.8.8.${last}/v1`;
        expect(assertSafeCustomBaseUrl(publicIp)).toBe(publicIp);
        expect(isSelfHostLocalMediaUrl(publicIp)).toBe(false);
        expect(isSafeExternalByokUrl(publicIp)).toBe(true);
        const withCredentials = new URL(publicUrl);
        withCredentials.username = `u${username}`;
        withCredentials.password = password;
        expect(isSelfHostLocalMediaUrl(withCredentials.href)).toBe(true);
        expect(() => assertSafeCustomBaseUrl(withCredentials.href)).toThrow(
          FlowLlmInvalidBaseUrlError,
        );
        expect(isSafeExternalByokUrl(withCredentials.href)).toBe(false);
      },
    ),
    { numRuns: 2000 },
  );
});

it("never loads personal BYOK overrides in Cloud mode", async () => {
  vi.stubEnv("SELF_HOST_MODE", "false");
  await expect(getByokOverridesForUser("user-cloud-isolated")).resolves.toBeUndefined();
});

it("isolates personal keys from environment proxy URLs and models, including mixed and whitespace-only keys", () => {
  const key = fc.constantFrom(undefined, "   ", "personal");
  const override = fc.constantFrom(undefined, "  ", "https://personal.example/v1");
  const model = fc.constantFrom(undefined, " ", "personal-model");
  const credentials = fc.record({
    openaiApiKey: key,
    deepseekApiKey: key,
    anthropicApiKey: key,
    openaiBaseUrl: override,
    deepseekBaseUrl: override,
    anthropicBaseUrl: override,
    openaiModel: model,
    deepseekModel: model,
    anthropicModel: model,
  });
  const serverKey = fc.constantFrom(undefined, " ", "server");
  const keys = fc.record({
    OPENAI_API_KEY: serverKey,
    DEEPSEEK_API_KEY: serverKey,
    ANTHROPIC_API_KEY: serverKey,
  });
  fc.assert(
    fc.property(credentials, keys, fc.boolean(), (personal, server, selfHost) => {
      const env = {
        ...server,
        OPENAI_BASE_URL: "https://proxy.example/openai",
        OPENAI_MODEL: "proxy-openai",
        DEEPSEEK_BASE_URL: "https://proxy.example/deepseek",
        DEEPSEEK_MODEL: "proxy-deepseek",
        ANTHROPIC_BASE_URL: "https://proxy.example/anthropic",
        ANTHROPIC_MODEL: "proxy-anthropic",
      };
      const provider = resolveLlmProvider(env, personal, { selfHost });
      const vendor = (["openai", "deepseek", "anthropic"] as const).find((v) =>
        personal[`${v}ApiKey`]?.trim(),
      );
      if (!vendor) {
        expect(provider).toEqual(resolveLlmProvider(env, undefined, { selfHost }));
        return;
      }
      const official = {
        openai: ["https://api.openai.com/v1", undefined],
        deepseek: ["https://api.deepseek.com", "deepseek-chat"],
        anthropic: ["https://api.anthropic.com", "claude-sonnet-4-6"],
      } as const;
      const baseURL = personal[`${vendor}BaseUrl`]?.trim() || official[vendor][0];
      const chosenModel = personal[`${vendor}Model`]?.trim() || official[vendor][1];
      expect(provider).toMatchObject({
        vendor,
        source: "byok",
        apiKey: "personal",
        baseURL,
        model: chosenModel,
      });
      expect(resolveFlowLlmTransport(personal)).toMatchObject({
        apiKey: "personal",
        baseURL,
        model: chosenModel ?? "gpt-4o-mini",
      });
    }),
    { numRuns: 2000 },
  );
});
