const FEISHU_COMMUNITY_URL =
  "https://applink.feishu.cn/client/chat/chatter/add_by_link?link_token=a60nbd09-a1f1-4144-9b1b-72373b88182c";

export const FEEDBACK_ISSUES_URL = "https://github.com/Berryon/berryon/issues/new";
export const DESKTOP_RELEASES_URL = "https://github.com/Berryon/berryon/releases";

type CommunityLinkInput = {
  locale: string | undefined;
  discordUrl: string;
};

type CommunityLink = {
  href: string;
  headerLabelKey: "public:header.discord" | "public:header.community";
  footerLabelKey: "public:footer.joinDiscord" | "public:footer.joinCommunity";
};

export function getCommunityLink({ locale, discordUrl }: CommunityLinkInput): CommunityLink {
  const isChinese = locale?.toLowerCase().startsWith("zh") ?? false;

  if (isChinese) {
    return {
      href: FEISHU_COMMUNITY_URL,
      headerLabelKey: "public:header.community",
      footerLabelKey: "public:footer.joinCommunity",
    };
  }

  return {
    href: discordUrl,
    headerLabelKey: "public:header.discord",
    footerLabelKey: "public:footer.joinDiscord",
  };
}
