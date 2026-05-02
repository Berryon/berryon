import assert from "node:assert/strict";
import test from "node:test";
import { getCommunityLink } from "./community-link";

test("community link routes English users to Discord", () => {
  assert.deepEqual(
    getCommunityLink({
      locale: "en",
      discordUrl: "https://discord.gg/example",
    }),
    {
      href: "https://discord.gg/example",
      headerLabelKey: "public:header.discord",
      footerLabelKey: "public:footer.joinDiscord",
    },
  );
});

test("community link routes Chinese users to Feishu", () => {
  assert.deepEqual(
    getCommunityLink({
      locale: "zh-CN",
      discordUrl: "https://discord.gg/example",
    }),
    {
      href: "https://applink.feishu.cn/client/chat/chatter/add_by_link?link_token=a60nbd09-a1f1-4144-9b1b-72373b88182c",
      headerLabelKey: "public:header.community",
      footerLabelKey: "public:footer.joinCommunity",
    },
  );
});
