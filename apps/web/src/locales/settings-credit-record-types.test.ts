import assert from "node:assert/strict";
import test from "node:test";
import { CREDIT_RECORD_TYPES } from "@repo/shared";
import { settings as enSettings } from "./en/settings";
import { settings as zhSettings } from "./zh-CN/settings";

test("settings usage record type labels cover every credit record type", () => {
  const enRecordTypes = enSettings.usage.recordTypes as Record<string, string | undefined>;
  const zhRecordTypes = zhSettings.usage.recordTypes as Record<string, string | undefined>;

  for (const type of CREDIT_RECORD_TYPES) {
    assert.equal(typeof enRecordTypes[type], "string", `missing en label: ${type}`);
    assert.equal(typeof zhRecordTypes[type], "string", `missing zh-CN label: ${type}`);
  }
});
