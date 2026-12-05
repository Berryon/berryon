import { quoteVideoCredits } from "@repo/shared";
import type { FeishuCard } from "../feishu/custom-bot";

const SEEDANCE_25_FLASH_PAGE_URL = "https://berryon.ai/seedance-2-5-flash";

const flashQuote = (resolution: "480p" | "720p", duration: number) =>
  quoteVideoCredits({ modelId: "seedance-2-5-flash", duration, resolution }).finalCredits;

const fiveSecond720p = flashQuote("720p", 5);
const fiveSecond480p = flashQuote("480p", 5);

export function buildSeedance25FlashReleaseCard(): FeishuCard {
  return {
    schema: "2.0",
    config: {
      update_multi: true,
      width_mode: "default",
      enable_forward: true,
      summary: {
        content: "Seedance 2.5 Flash 上线：480p / 720p，没有 1080p",
      },
    },
    header: {
      title: { tag: "plain_text", content: "Seedance 2.5 Flash 上线" },
      subtitle: { tag: "plain_text", content: "更快的低价档 · 原生声音 · 4–30 秒" },
      template: "green",
      icon: { tag: "standard_icon", token: "notice_colorful" },
      text_tag_list: [
        {
          tag: "text_tag",
          text: { tag: "plain_text", content: "NEW" },
          color: "green",
        },
      ],
    },
    body: {
      direction: "vertical",
      padding: "12px 12px 20px 12px",
      vertical_spacing: "12px",
      elements: [
        {
          tag: "markdown",
          content:
            "**480p / 720p 文生视频，带原生声音**\n\nSeedance 2.5 Flash 是 Seedance 2.5 的低价档。没有 1080p、4K 和草稿。需要这些能力请继续用 Seedance 2.5。",
        },
        {
          tag: "column_set",
          flex_mode: "trisect",
          horizontal_spacing: "8px",
          columns: [
            {
              tag: "column",
              background_style: "green-50",
              padding: "12px",
              vertical_spacing: "4px",
              elements: [
                {
                  tag: "markdown",
                  content: `**<font color='green'>${fiveSecond480p} 积分</font>**\n5 秒 · 480p`,
                  text_align: "center",
                },
              ],
            },
            {
              tag: "column",
              background_style: "turquoise-50",
              padding: "12px",
              vertical_spacing: "4px",
              elements: [
                {
                  tag: "markdown",
                  content: `**<font color='turquoise'>${fiveSecond720p} 积分</font>**\n5 秒 · 720p`,
                  text_align: "center",
                },
              ],
            },
            {
              tag: "column",
              background_style: "wathet-50",
              padding: "12px",
              vertical_spacing: "4px",
              elements: [
                {
                  tag: "markdown",
                  content: "**<font color='wathet'>目录价</font>**\n尚未用 cost 核对",
                  text_align: "center",
                },
              ],
            },
          ],
        },
        {
          tag: "markdown",
          content:
            "公开页是文生视频：提示词、时长、画幅、480p/720p、原生声音。不接收参考图或参考视频，因此没有按参考视频输入价报价。积分来自 APIMart Gold 目录价（480p $0.06312/秒，720p $0.14192/秒），还没有用返回的 cost 实测。",
        },
        {
          tag: "button",
          text: { tag: "plain_text", content: "打开 Seedance 2.5 Flash" },
          type: "primary_filled",
          size: "large",
          width: "fill",
          icon: { tag: "standard_icon", token: "link-copy_outlined" },
          behaviors: [
            {
              type: "open_url",
              default_url: SEEDANCE_25_FLASH_PAGE_URL,
            },
          ],
        },
      ],
    },
  };
}
