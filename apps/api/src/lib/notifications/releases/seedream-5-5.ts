import type { FeishuCard } from "../feishu/custom-bot";

const SEEDREAM_55_MODEL_PAGE_URL = "https://berryon.ai/seedream-5-5";

export function buildSeedream55ReleaseCard(): FeishuCard {
  return {
    schema: "2.0",
    config: {
      update_multi: true,
      width_mode: "default",
      enable_forward: true,
      summary: {
        content: "Seedream 5.5 上线：多轮改图更稳，小字更准",
      },
    },
    header: {
      title: { tag: "plain_text", content: "Seedream 5.5 上线" },
      subtitle: { tag: "plain_text", content: "多轮改图更稳 · 密集小字更准 · 现在可用" },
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
            "**改很多轮，没动的地方尽量不动**\n\nSeedream 5.5 反复编辑时保持未改动区域，密集中英文小字更准，写实感更强。画布和模型页同步可用。",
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
                  content: "**<font color='green'>更稳</font>**\n多轮编辑不跑偏",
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
                  content: "**<font color='turquoise'>更准</font>**\n海报小字更清晰",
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
                  content: "**<font color='wathet'>4 算力起</font>**\n1K 4 / 2K 6 算力",
                  text_align: "center",
                },
              ],
            },
          ],
        },
        {
          tag: "markdown",
          content:
            "1K 或 2K，每次 1 张，最多 10 张参考图。透明底和图层拆分暂未开放，需要拆层请继续用 Seedream 5.0 Pro 图层工具。",
        },
        {
          tag: "button",
          text: { tag: "plain_text", content: "打开 Seedream 5.5 模型页" },
          type: "primary_filled",
          size: "large",
          width: "fill",
          icon: { tag: "standard_icon", token: "link-copy_outlined" },
          behaviors: [
            {
              type: "open_url",
              default_url: SEEDREAM_55_MODEL_PAGE_URL,
            },
          ],
        },
      ],
    },
  };
}
