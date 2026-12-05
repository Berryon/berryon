import type { FeishuCard } from "../feishu/custom-bot";

const LAYERIZE_HERO_IMAGE_KEY = "img_v3_0214j_f131fa86-4cd1-4c13-97ac-cf743c66913g";
const LAYERIZE_GUIDE_IMAGE_KEY = "img_v3_0214j_d1a57ec7-5e04-43c5-bd49-fc38e2d3adag";

export function buildLayerizeReleaseCard(): FeishuCard {
  return {
    schema: "2.0",
    config: {
      update_multi: true,
      width_mode: "default",
      enable_forward: true,
      summary: {
        content: "新图层分离上线：一张平面图，拆成可编辑透明图层",
      },
    },
    header: {
      title: { tag: "plain_text", content: "新图层分离上线" },
      subtitle: { tag: "plain_text", content: "Seedream 5 Pro Layerize · 现在可用" },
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
          tag: "img",
          img_key: LAYERIZE_HERO_IMAGE_KEY,
          title: { tag: "plain_text", content: "① 一张图，拆成可编辑图层" },
          alt: {
            tag: "plain_text",
            content: "原始产品图经过图层分离后变成多个悬浮的透明图层",
          },
          scale_type: "fit_horizontal",
          corner_radius: "8px",
          preview: true,
        },
        {
          tag: "img",
          img_key: LAYERIZE_GUIDE_IMAGE_KEY,
          title: { tag: "plain_text", content: "② 选中图片，点击「拆分图层」" },
          alt: {
            tag: "plain_text",
            content: "Berryon 画布顶部的拆分图层功能入口",
          },
          scale_type: "fit_horizontal",
          corner_radius: "8px",
          preview: true,
        },
        {
          tag: "markdown",
          content:
            "**一张平面图，拆成可独立编辑的透明图层**\n\n新模型能够识别画面里的主体、物件和背景，并补全被遮挡区域。拆完后，每一层都可以单独移动、编辑和下载。",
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
                  content: "**<font color='green'>更好用</font>**\n透明 PNG + 重建背景",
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
                  content: "**<font color='turquoise'>首次免费</font>**\n首次成功拆分 0 算力",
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
                  content: "**<font color='wathet'>按结果计费</font>**\n只收实际生成的图层",
                  text_align: "center",
                },
              ],
            },
          ],
        },
        {
          tag: "button",
          text: { tag: "plain_text", content: "立即体验图层分离" },
          type: "primary_filled",
          size: "large",
          width: "fill",
          icon: { tag: "standard_icon", token: "link-copy_outlined" },
          behaviors: [
            {
              type: "open_url",
              default_url: "https://berryon.ai/seedream-5-pro-layerize",
            },
          ],
        },
      ],
    },
  };
}
