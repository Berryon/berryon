# Prompt policy word data

Source: https://github.com/konsheng/Sensitive-lexicon
Revision: `d967c30b053fa40b06c5a0dddf0be493f2dfae46`
License: MIT; full upstream notice is preserved in LICENSE.
Imported categories: `Vocabulary/政治类型.txt`, `Vocabulary/色情类型.txt`.
`words.ts` trims blank lines and deduplicates entries. It omits these ambiguous terms:

丝袜, 亚情, 人兽, 人妻, 体位, 前凸后翘, 华国, 双臀, 后庭, 国峰, 大波, 奈美, 好嫩, 小穴, 应召, 拔出来, 捏弄, 推油, 插进, 改革历程, 政府, 文做, 无修正, 淫威, 熟女, 熟妇, 熟母, 美少妇, 美幼, 美腿, 舞女, 色区, 色猫, 色界, 色盟, 色色, 虎骑, 被干, 裤袜, 调教, 释欲

English nudity/sexual terms, Chinese nudity terms, political events and common traditional
spellings are maintained explicitly in `../generation-prompt-policy.ts`. No remote dictionary
is loaded at runtime. Review changes to the pinned data before updating it.

This code revision uses `lexical-v4`. These literal rules are the fallback for generation
prompts and exclusions only when both APIMart and DeepSeek semantic moderation are absent or
unavailable; they do not classify intent or images. Enabled APIMart semantic moderation reviews the prompt and `negativePrompt` together
in their `prompt\n\nAvoid: negativePrompt` context, including ambiguous sexual/child-safety
wording; political and indirect-image restrictions remain deterministic. Ordinary conversation is
not filtered. APIMart is primary: valid clear/blocked verdicts never call DeepSeek. Only primary
unavailability invokes the text-only DeepSeek Flash fallback, using existing `DEEPSEEK_API_KEY`,
`DEEPSEEK_BASE_URL` and `DEEPSEEK_MODEL` (default `deepseek-flash`). Its 5-second call requests
`reasoningEffort: "none"` and JSON mode with strict server schema validation. It shares the Agent model factory,
SDK and `AGENT_V2_DEEPSEEK_PROTOCOL` switch (Responses by default, Chat Completions for rollback).
Valid semantic clear verdicts
skip the sexual dictionary; boolean category flags reject only the current request. Self-reported
0..1 scores are observations, not rejection thresholds or calibrated accuracy evidence. Both
services unavailable reaches this dictionary and existing fail-closed behavior; reference/output
image moderation does not use DeepSeek. PR #596 implementation, merge and deployment are separate
evidence states. See [prompt policy](../../../../../docs/operations/generation-content-policy.md).
The broad upstream GFW/religion/geography/advertising lists are not imported.

`multilingual-words.ts` also exports `multilingualSexualStems`, hand-maintained here rather than
imported: word prefixes that cover the inflected forms of Russian and Ukrainian nudity vocabulary.
`prompt-policy/child-safety.ts` and `prompt-policy/pattern.ts` are likewise local, reviewable data
with no upstream source. The child-safety fallback is intentionally stricter than the upstream
sexual-content list: it rejects a minor indicator next to swimwear or underwear vocabulary, which can block children's
swimwear product prompts as collateral. Ambiguous `underage`, `loli` and `shota` are minor indicators,
not standalone violations. Keep the two lists separate when editing; only the child-safety fallback
may reject a prompt that contains no sexual term. Content rejections block the current generation
request only and produce alert/audit evidence; they never automatically ban an account or delete
its sessions.
