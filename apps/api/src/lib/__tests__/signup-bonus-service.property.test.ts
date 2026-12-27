/**
 * Race repeated evaluations with email aliases, shared IPs and optional reward events or cookies.
 * Assert one grant per user and canonical email, a daily cap per recorded IP, and no eligible
 * rejection when capacity remains. Guards d74e47e34, 12c3170ef, 6365f07c8 and 1d3766ea2.
 */
import { SIGNUP_BONUS_MICRO_USD } from "@repo/shared";
import { and, eq, inArray } from "drizzle-orm";
import fc from "fast-check";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { db } from "../../db";
import { balanceLedger, rewardEvents, user } from "../../db/schema";
import { createTestUser } from "../../test/setup";
import { canonicalizeEmailForReward, getRegistrationEmailBlockReason } from "../email-risk";
import { hashRewardIdentifier, SIGNUP_REWARD_EVENT_COOKIE } from "../reward-event-service";
import {
  registerSecurityPolicyProvider,
  resetSecurityPolicyProvider,
} from "../security-policy-registry";
import { ensureSignupBonusEvaluated } from "../signup-bonus-service";

const DAILY_IP_CAP = 2;
const RUNS = Number(process.env.SIGNUP_BONUS_PROPERTY_RUNS ?? 15);

type Alias = "plain" | "dots" | "plus" | "upper" | "googlemail" | "untrusted";
type Spec = {
  person: number;
  alias: Alias;
  ip: number;
  pending: "none" | "cookie" | "emailFallback";
  evaluations: number;
};

const spec: fc.Arbitrary<Spec> = fc.record({
  person: fc.integer({ min: 0, max: 3 }),
  alias: fc.constantFrom<Alias>("plain", "dots", "plus", "upper", "googlemail", "untrusted"),
  ip: fc.integer({ min: 0, max: 1 }),
  pending: fc.constantFrom("none", "none", "cookie", "emailFallback"),
  evaluations: fc.integer({ min: 1, max: 3 }),
});

function aliasEmail(local: string, alias: Alias): string {
  switch (alias) {
    case "plain":
      return `${local}@gmail.com`;
    case "dots":
      return `${local.slice(0, 3)}.${local.slice(3)}@gmail.com`;
    case "plus":
      return `${local}+promo@gmail.com`;
    case "upper":
      return `${local.toUpperCase()}@gmail.com`;
    case "googlemail":
      return `${local}@googlemail.com`;
    case "untrusted":
      return `${local}@untrusted-mail.test`;
  }
}

describe("signup bonus properties", () => {
  beforeEach(() => {
    registerSecurityPolicyProvider({
      signupRisk: {
        getRegistrationEmailBlockReason: (email) =>
          email.toLowerCase().endsWith("@gmail.com") ||
          email.toLowerCase().endsWith("@googlemail.com")
            ? null
            : "untrusted_email_domain",
        canonicalizeEmailForReward: (email) => {
          const [rawLocal = "", rawDomain = ""] = email.trim().toLowerCase().split("@");
          if (rawDomain === "gmail.com" || rawDomain === "googlemail.com") {
            return `${rawLocal.split("+")[0].replace(/\./g, "")}@gmail.com`;
          }
          return `${rawLocal}@${rawDomain}`;
        },
        getSignupBonusLimits: () => ({
          dailyIpLimit: DAILY_IP_CAP,
          weeklyIpLimit: 5,
          rollingDayMs: 24 * 60 * 60 * 1000,
          rollingWeekMs: 7 * 24 * 60 * 60 * 1000,
          newAccountEvaluationWindowMs: 60 * 60 * 1000,
          requireOAuthForSignupBonus: false,
        }),
      },
    });
  });

  afterEach(() => {
    resetSecurityPolicyProvider();
  });

  it("grants each user, person, and IP within its limits under racing evaluations", async () => {
    await fc.assert(
      fc.asyncProperty(
        // Exact emails must be unique accounts; aliases of one person may coexist.
        fc.uniqueArray(spec, {
          minLength: 1,
          maxLength: 7,
          selector: (s) => `${s.person}:${s.alias}`,
        }),
        fc.integer({ min: 0, max: 2 ** 31 }),
        async (specs, shuffleSeed) => {
          const startUtcDay = new Date().toISOString().slice(0, 10);
          const nonce = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
          const ips = [`198.51.100.${nonce}`, `203.0.113.${nonce}`];
          const accounts: Array<Spec & { id: string; email: string; cookie?: string }> = [];
          for (const s of specs) {
            const email = aliasEmail(`person${s.person}x${nonce}`, s.alias);
            const created = await createTestUser({
              email,
              balanceMicroUsd: 0,
              signupAttribution: {
                version: 1,
                firstTouch: null,
                capturedAt: null,
                method: "google_oauth",
              },
            });
            let cookie: string | undefined;
            if (s.pending !== "none") {
              const [event] = await db
                .insert(rewardEvents)
                .values({
                  type: "signup_bonus",
                  status: "pending",
                  amount: 0,
                  emailHash: hashRewardIdentifier(canonicalizeEmailForReward(email)),
                  ipHash: hashRewardIdentifier(ips[s.ip]),
                })
                .returning();
              if (s.pending === "cookie") cookie = `${SIGNUP_REWARD_EVENT_COOKIE}=${event.id}`;
            }
            accounts.push({ ...s, id: created.id, email, cookie });
          }

          const requests = accounts.flatMap((a) =>
            Array.from({ length: a.evaluations }, () => () => {
              const app = new Hono().get("/evaluate", async (c) => {
                await ensureSignupBonusEvaluated(c, a.id, a.email);
                return c.json({ ok: true });
              });
              return app.request("/evaluate", {
                headers: {
                  "cf-connecting-ip": ips[a.ip],
                  ...(a.cookie ? { cookie: a.cookie } : {}),
                },
              });
            }),
          );
          // Deterministic shuffle so a failing order reproduces from the seed.
          let state = shuffleSeed;
          for (let i = requests.length - 1; i > 0; i -= 1) {
            state = (state * 1103515245 + 12345) % 2 ** 31;
            const j = state % (i + 1);
            [requests[i], requests[j]] = [requests[j], requests[i]];
          }
          await Promise.all(requests.map((send) => send()));

          const ids = accounts.map((a) => a.id);
          const ledger = await db
            .select()
            .from(balanceLedger)
            .where(and(inArray(balanceLedger.userId, ids), eq(balanceLedger.type, "signup_bonus")));
          const balances = await db
            .select({ id: user.id, balanceMicroUsd: user.balanceMicroUsd })
            .from(user)
            .where(inArray(user.id, ids));
          const granted = await db
            .select()
            .from(rewardEvents)
            .where(
              and(
                inArray(rewardEvents.userId, ids),
                eq(rewardEvents.type, "signup_bonus"),
                eq(rewardEvents.status, "granted"),
              ),
            );
          const context = JSON.stringify({ specs, shuffleSeed });

          // Each user holds at most one bonus, and the balance matches the ledger.
          for (const a of accounts) {
            const rows = ledger.filter((row) => row.userId === a.id);
            expect(rows.length, context).toBeLessThanOrEqual(1);
            const balance = balances.find((row) => row.id === a.id)?.balanceMicroUsd;
            expect(balance, context).toBe(rows.length * SIGNUP_BONUS_MICRO_USD);
            expect(granted.filter((event) => event.userId === a.id).length, context).toBe(
              rows.length,
            );
          }
          const grantedUsers = new Set(ledger.map((row) => row.userId));
          const isGranted = (a: (typeof accounts)[number]) => grantedUsers.has(a.id);

          // Each person, across all of their aliases, receives at most one bonus.
          for (const person of new Set(accounts.map((a) => a.person))) {
            const aliases = accounts.filter((a) => a.person === person && a.alias !== "untrusted");
            expect(aliases.filter(isGranted).length, context).toBeLessThanOrEqual(1);
          }
          // Untrusted domains never receive a bonus.
          for (const a of accounts) {
            if (getRegistrationEmailBlockReason(a.email)) expect(isGranted(a), context).toBe(false);
          }
          // The daily cap resets at UTC midnight; a run that straddles it has two days of grants.
          if (new Date().toISOString().slice(0, 10) !== startUtcDay) return;
          // Each IP stays within the daily cap. The cap applies to the IP recorded on the reward
          // event, which is where signup started: an alias can claim a sibling's pending event
          // through the email fallback, so the request IP is not the one that counts.
          const grantsPerIpHash = new Map<string, number>();
          for (const event of granted) {
            expect(event.ipHash, context).not.toBeNull();
            const ipHash = event.ipHash as string;
            grantsPerIpHash.set(ipHash, (grantsPerIpHash.get(ipHash) ?? 0) + 1);
          }
          for (const count of grantsPerIpHash.values()) {
            expect(count, context).toBeLessThanOrEqual(DAILY_IP_CAP);
          }
          // Liveness: an eligible person goes without only when each of their accounts was
          // refused because the IP recorded for that evaluation was already full.
          const blocked = await db
            .select()
            .from(rewardEvents)
            .where(
              and(
                inArray(rewardEvents.userId, ids),
                eq(rewardEvents.type, "signup_bonus"),
                eq(rewardEvents.status, "blocked"),
              ),
            );
          for (const person of new Set(accounts.map((a) => a.person))) {
            const eligible = accounts.filter(
              (a) => a.person === person && !getRegistrationEmailBlockReason(a.email),
            );
            if (eligible.length === 0 || eligible.some(isGranted)) continue;
            for (const a of eligible) {
              const refusals = blocked.filter(
                (event) => event.userId === a.id && event.reason === "ip_daily_limit",
              );
              expect(
                refusals.length,
                `no IP-cap refusal for ${a.email}: ${context}`,
              ).toBeGreaterThan(0);
              for (const refusal of refusals) {
                expect(grantsPerIpHash.get(refusal.ipHash ?? ""), context).toBe(DAILY_IP_CAP);
              }
            }
          }
        },
      ),
      {
        numRuns: RUNS,
        // Always run the cross-IP cases where one alias claims a sibling's pending event through
        // the email fallback, so the cap counts the event's IP rather than the request's.
        examples: [
          [
            [
              { person: 0, alias: "plain", ip: 1, pending: "none", evaluations: 1 },
              { person: 1, alias: "plain", ip: 1, pending: "none", evaluations: 1 },
              { person: 2, alias: "plain", ip: 1, pending: "none", evaluations: 1 },
              { person: 3, alias: "plain", ip: 1, pending: "none", evaluations: 1 },
              { person: 3, alias: "dots", ip: 0, pending: "emailFallback", evaluations: 1 },
            ],
            0,
          ],
          [
            [
              { person: 0, alias: "plain", ip: 0, pending: "none", evaluations: 1 },
              { person: 1, alias: "plain", ip: 0, pending: "none", evaluations: 1 },
              { person: 2, alias: "plain", ip: 0, pending: "none", evaluations: 1 },
              { person: 3, alias: "plain", ip: 1, pending: "none", evaluations: 2 },
              { person: 3, alias: "dots", ip: 0, pending: "cookie", evaluations: 1 },
            ],
            7,
          ],
        ],
      },
    );
  }, 120_000);
});
