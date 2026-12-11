/**
 * Bug class: Agent trace redaction that leaks a secret or changes output when applied twice.
 * Guards the 2026-07-21 series: 8701fee2e (embedded URLs), 20e7b8ed1 (URL boundaries),
 * 4d7e4791e, a6c1a3a05 (idempotent), e0e470f06 (fail closed), 6673c2f99 (malformed values),
 * 3830aacc5 (every data URL), 33dbe7d9f (linear scanning).
 *
 * Properties: a secret placed under any spelling of a sensitive key, in any sensitive query
 * parameter, or after a data URL never survives; redaction is idempotent; and text without
 * sensitive content passes through unchanged.
 */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { sanitizeAgentConversationValue as sanitize } from "./admin-agent-conversation-sanitizer";

const SENSITIVE_KEYS = [
  "authorization",
  "proxy-authorization",
  "x-api-key",
  "cookie",
  "set-cookie",
  "api_key",
  "api_secret",
  "auth_token",
  "token",
  "access_token",
  "refresh_token",
  "session_token",
  "id_token",
  "password",
  "secret",
  "client_secret",
  "credential",
  "private_key",
  "secret_key",
];
const SENSITIVE_QUERY_KEYS = [
  ...SENSITIVE_KEYS,
  "signature",
  "sig",
  "security_token",
  "X-Amz-Signature",
  "X-Amz-Credential",
  "X-Amz-Security-Token",
  "X-Goog-Signature",
  "X-Goog-Credential",
  "X-Goog-Security-Token",
];

/** Re-spells a key with any casing and separators; the sanitizer normalizes both away. */
const KEY_SEPARATORS = ["-", "_", ".", " ", ""];
// Raw whitespace cannot appear in a URL; query keys encode it as "+" or "%20".
const QUERY_KEY_SEPARATORS = ["-", "_", ".", "+", "%20", ""];

const spelling = (key: string, separators: string[] = KEY_SEPARATORS) =>
  fc
    .tuple(
      fc.array(fc.boolean(), { minLength: key.length, maxLength: key.length }),
      fc.constantFrom(...separators),
    )
    .map(([upper, separator]) =>
      [...key]
        .map((character, index) => {
          if (/[-_ ]/.test(character)) return separator;
          return upper[index] ? character.toUpperCase() : character.toLowerCase();
        })
        .join(""),
    );

const percentEncode = (key: string) =>
  [...key].map((character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`).join("");

const sensitiveKey = fc.constantFrom(...SENSITIVE_KEYS).chain(spelling);
const sensitiveQueryKey = fc.constantFrom(...SENSITIVE_QUERY_KEYS).chain((key) =>
  fc.oneof(
    spelling(key, QUERY_KEY_SEPARATORS),
    // A fully percent-encoded key, encoded once as a URL encoder would.
    spelling(key, ["-", "_", ".", ""]).map(percentEncode),
  ),
);

const secret = fc
  .stringMatching(/^[A-Za-z0-9%+/=._~-]{1,24}$/)
  .map((value) => `S3CRET${value.replace(/[&#]/g, "")}`);
const proseCharacter = fc.constantFrom(..."abc XYZ 123 ,.:;!()[]{}'\"中文");
const prose = fc.string({ unit: proseCharacter, maxLength: 20 });
const plainQuery = fc.array(
  fc.tuple(fc.constantFrom("size", "w", "page", "lang"), fc.stringMatching(/^[a-z0-9]{0,6}$/)),
  { maxLength: 3 },
);

/**
 * A URL that carries `secretValue` in a sensitive parameter, among plain parameters, either in
 * the query string or in the fragment (OAuth implicit flow).
 */
const signedUrl = (secretValue: string) =>
  fc
    .tuple(
      fc.constantFrom("https://cdn.example.com/a.png", "http://x.test/p/q", "https://r2.test/o"),
      plainQuery,
      sensitiveQueryKey,
      plainQuery,
      fc.constantFrom("", "#frag", "#"),
      fc.boolean(),
    )
    .map(([base, before, key, after, fragment, inFragment]) => {
      const pairs = [
        ...before.map(([k, v]) => `${k}=${v}`),
        `${key}=${secretValue}`,
        ...after.map(([k, v]) => `${k}=${v}`),
      ].join("&");
      return inFragment ? `${base}#${pairs}` : `${base}?${pairs}${fragment}`;
    });

const jsonValue = fc.jsonValue({ maxDepth: 3 });

describe("Agent trace redaction properties", () => {
  it("removes a secret stored under any spelling of a sensitive key, at any depth", () => {
    fc.assert(
      fc.property(
        sensitiveKey,
        secret,
        fc.array(fc.constantFrom("payload", "headers", "items", "0"), { maxLength: 4 }),
        jsonValue,
        (key, value, path, sibling) => {
          let tree: unknown = { [key]: value, sibling };
          for (const segment of path) {
            tree = segment === "0" ? [tree] : { [segment]: tree };
          }
          expect(JSON.stringify(sanitize(tree))).not.toContain(value);
        },
      ),
    );
  });

  it("removes a secret carried in a sensitive query parameter of an embedded URL", () => {
    fc.assert(
      fc.property(
        secret.chain((value) => fc.tuple(fc.constant(value), signedUrl(value))),
        prose,
        fc.constantFrom("", " ", "\n", "(", '"'),
        ([value, url], before, opener) => {
          const text = `${before}${opener}${url}`;
          const result = sanitize(text) as string;
          expect(result).not.toContain(value);
          expect(result.startsWith(`${before}${opener}`)).toBe(true);
        },
      ),
    );
  });

  it("removes everything after a data URL", () => {
    fc.assert(
      fc.property(
        prose,
        fc.constantFrom("data:", "DATA:", "Data:"),
        fc.string(),
        (before, scheme, payload) => {
          const result = sanitize(`${before} ${scheme}${payload}`) as string;
          expect(result).toBe(`${before} [REDACTED_DATA_URL]`);
        },
      ),
    );
  });

  it("is idempotent for any value", () => {
    const traced = fc.oneof(
      jsonValue,
      secret.chain(signedUrl),
      fc.tuple(prose, secret.chain(signedUrl), prose).map((parts) => parts.join(" ")),
      fc.dictionary(sensitiveKey, jsonValue),
    );
    fc.assert(
      fc.property(traced, (value) => {
        const once = sanitize(value);
        expect(sanitize(once)).toEqual(once);
      }),
    );
  });

  it("passes through text and keys that carry nothing sensitive", () => {
    const harmlessKey = fc.constantFrom("prompt", "model", "input_tokens", "status", "url");
    fc.assert(
      fc.property(
        fc.dictionary(harmlessKey, fc.oneof(prose, fc.integer(), fc.boolean())),
        fc
          .tuple(prose, plainQuery)
          .map(
            ([text, query]) =>
              `${text} https://cdn.example.com/a.png?${query.map(([k, v]) => `${k}=${v}`).join("&")}`,
          ),
        (record, text) => {
          expect(sanitize(record)).toEqual(record);
          expect(sanitize(text)).toBe(text);
        },
      ),
    );
  });
});
