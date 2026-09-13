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

This is a literal generation-prompt policy, including negative prompts; it does not classify
intent or images. A negated occurrence is still rejected. Ordinary conversation is not filtered.
The broad upstream GFW/religion/geography/advertising lists are not imported.
