import type { MarketingToolPage } from "../schemas";

type ToolPageCopy = Pick<MarketingToolPage, "description" | "faqs" | "primaryKeyword" | "title"> & {
  seo: Pick<MarketingToolPage["seo"], "description" | "title">;
};

export const zhToolPageCopy: Record<string, ToolPageCopy> = {
  "ai-background-remover": {
    title: "AI 背景移除工具",
    description:
      "上传一张不超过 20 MB 的 JPG、PNG 或 WebP，用 AI 移除背景，检查复杂边缘，再继续在 Berryon 编辑结果。",
    primaryKeyword: "AI 背景移除工具",
    faqs: [
      {
        question: "AI 背景移除工具支持哪些文件？",
        answer: "支持一张不超过 20 MB 的 JPG、PNG 或 WebP。请只使用自己拥有或获准编辑的图片。",
      },
      {
        question: "移除背景需要登录或消耗点数吗？",
        answer:
          "需要。选择文件时只生成本地预览，真正运行 AI 去背景任务需要登录并消耗 Berryon 点数。",
      },
      {
        question: "结果会带透明背景吗？",
        answer:
          "任务会返回分离出的主体，用于透明背景工作流。发布前请把结果分别叠在明暗背景上检查。",
      },
      {
        question: "哪些边缘最难处理干净？",
        answer: "发丝、绒毛、玻璃、烟雾、细背带、辐条、柔和阴影和低反差边界都需要放大复核。",
      },
      {
        question: "去背景后下一步应该做什么？",
        answer:
          "可以把同一个结果继续带进 Berryon。交付尺寸使用本地图片尺寸调整工具，只有确实缺少细节时才考虑 AI 放大。",
      },
    ],
    seo: {
      title: "AI 背景移除工具 – 在线移除图片背景 | Berryon",
      description:
        "上传 JPG、PNG 或 WebP，用 AI 移除图片背景，检查复杂边缘，再继续在 Berryon 编辑抠图。运行需要登录和点数。",
    },
  },
  "ai-image-upscaler": {
    title: "AI 图片放大器",
    description: "上传图片，用 AI 放大并增强清晰度，再把结果带到 Berryon 画布继续编辑。",
    primaryKeyword: "AI 图片放大器",
    faqs: [
      {
        question: "我可以在这个页面放大图片吗？",
        answer: "可以。上传图片、登录后即可在当前页运行一次 AI 图片放大任务。",
      },
      {
        question: "这和浏览器本地 resize 一样吗？",
        answer: "不一样。这里使用 AI 放大模型，因此需要登录和点数。",
      },
    ],
    seo: {
      title: "AI 图片放大器 | Berryon",
      description: "放大选中的 AI 图片结果，得到更清晰的商品、广告和信息图导出素材。",
    },
  },
  "ai-watermark-remover": {
    title: "AI 水印移除工具",
    description:
      "上传你拥有或有权编辑的图片，清理斜向防盗水印、AI 生图角标或导出预览水印，并检查重建区域是否自然。",
    primaryKeyword: "AI 水印移除工具",
    faqs: [
      {
        question: "我可以在这个页面移除水印吗？",
        answer:
          "仅限你拥有或有权编辑的图片，例如后台斜向防盗水印、AI 生图标识、预览水印或自己的审核覆盖文字。",
      },
      {
        question: "可以移除图库或创作者水印吗？",
        answer:
          "不可以。Berryon 不应用于移除第三方图片的版权标记、图库水印、创作者签名或权利声明。",
      },
    ],
    seo: {
      title: "AI 水印移除工具 | Berryon",
      description:
        "移除自有图片中的斜向防盗水印、AI 生图角标和预览水印，并继续在 Berryon 画布中编辑。",
    },
  },
  "ai-logo-generator": {
    title: "AI Logo 生成器",
    description:
      "雕塑感字母、趣味字标、让人记住的符号。用 GPT Image 2.5 或 GPT Image 2 探索八种鲜明方向，再把它变成你的品牌。",
    primaryKeyword: "AI Logo 生成器",
    faqs: [
      {
        question: "我可以在这个页面直接生成 logo 吗？",
        answer:
          "可以。选择具体的 logo 类型、填写品牌 brief、登录后即可在当前页面生成一版标志概念。",
      },
      {
        question: "生成的 logo 可以直接商用吗？",
        answer: "不建议直接当最终商标。请检查原创性，重建矢量稿，并在发布前做商标审查。",
      },
    ],
    seo: {
      title: "AI Logo 生成器 | Berryon",
      description:
        "根据品牌 brief 生成模块字标、字母标、App 图标和徽章等 logo 概念，并在 Berryon 画布中继续细化。",
    },
  },
  "ai-character-sheet-generator": {
    title: "AI 角色设定表生成器",
    description:
      "上传已有角色图，直接生成包含正面、侧面、背面、表情、服装细节和配色的统一角色设定表。",
    primaryKeyword: "AI 角色设定表",
    faqs: [
      {
        question: "AI 角色设定表生成器会生成什么？",
        answer:
          "它会在一张图片中生成同一个角色的正面、四分之三侧面、侧面、背面、表情特写和颜色材质栏。",
      },
      {
        question: "可以用 AI 制作角色转面图吗？",
        answer:
          "可以。上传角色参考图即可在当前页面生成，无需编辑提示词；使用前请逐一检查各视图中的脸、服装、配件和比例。",
      },
      {
        question: "怎样保持不同视图中的角色一致？",
        answer:
          "上传能清楚展示脸、发型、比例、服装、配件与配色的参考图。系统统一生成多视图，任何一个视图发生漂移时都应检查并重新生成。",
      },
      {
        question: "可以从已有图片生成角色设定表吗？",
        answer:
          "可以。上传你拥有或获准使用的角色图，登录并查看预计积分后，就能在当前页面生成第一版设定表。",
      },
      {
        question: "生成结果可以直接用于动画或 3D 建模吗？",
        answer:
          "请把它当作视觉参考，而不是精确技术图。交付前应检查轮廓、比例、服装结构和视图对齐。",
      },
    ],
    seo: {
      title: "AI 角色设定表与转面图生成器 | Berryon",
      description:
        "上传角色参考图，生成包含正面、侧面、背面、表情和配色的 AI 角色设定表。无需编辑提示词，生成需要登录和积分。",
    },
  },
  "photo-to-cartoon": {
    title: "照片转卡通风格",
    description: "选择独立的照片转动漫、欧美漫画或手工黏土动画工具。",
    primaryKeyword: "照片转卡通",
    faqs: [
      {
        question: "这里有哪些卡通风格？",
        answer: "你可以进入独立的动漫、欧美漫画或手工黏土动画工具，每页都会先展示准确效果。",
      },
      {
        question: "为什么要拆成三个页面？",
        answer:
          "三种视觉语言和搜索意图完全不同，拆开后无需面对含糊的 preset 菜单，也能立即看懂预期结果。",
      },
    ],
    seo: {
      title: "照片转卡通 AI 生成器 | Berryon",
      description: "选择独立的 AI 工具，把照片转成动漫、欧美漫画或手工黏土动画。",
    },
  },
  "ai-vintage-poster-maker": {
    title: "AI 复古海报生成器",
    description: "上传一张照片，把它转成有限色油墨、网点纹理和可编辑海报方向构成的复古印刷海报。",
    primaryKeyword: "复古海报生成器",
    faqs: [
      {
        question: "AI 复古海报生成器如何使用？",
        answer:
          "上传照片即可生成一版复古印刷效果，海报方向会自动应用，满意后可继续在 Berryon 画布编辑。",
      },
      {
        question: "什么照片适合转成复古海报？",
        answer: "主体明确、形状易读的照片效果更稳定，例如静物、食物、人像、旅行场景和商品图。",
      },
      {
        question: "生成的海报会保留原始构图吗？",
        answer:
          "提示词会要求保留主体和可辨认的排列关系，但插画语言、字体和印刷纹理可能改变部分细节。",
      },
      {
        question: "需要自己写复古海报提示词吗？",
        answer: "不需要。Berryon 会自动应用海报方向。请只使用自己拥有或获准编辑的照片。",
      },
    ],
    seo: {
      title: "AI 复古海报生成器 – 把照片转成复古印刷海报 | Berryon",
      description:
        "上传照片，用有限色油墨、网点纹理和可编辑的视觉方向生成复古海报，并在 Berryon 中继续创作。",
    },
  },
  "ai-risograph-generator": {
    title: "AI 孔版印刷 / Risograph 生成器",
    description:
      "上传一张照片，把它转成荧光专色油墨、网点颗粒和故意套印错位构成的孔版印刷（Risograph）成片。",
    primaryKeyword: "孔版印刷生成器",
    faqs: [
      {
        question: "AI 孔版印刷生成器如何使用？",
        answer:
          "上传照片即可生成一版 Risograph 孔版印刷效果，荧光专色方向会自动应用，满意后可继续在 Berryon 画布编辑。",
      },
      {
        question: "孔版印刷和复古海报有什么不同？",
        answer:
          "复古海报偏向中世纪胶印配色和图形化标题。孔版印刷使用荧光大豆专色、粗颗粒、叠印混合，并在未经涂布的纸上留下可见的套印错位。",
      },
      {
        question: "什么照片适合转成 Risograph 效果？",
        answer: "主体明确、形状易读的照片效果更稳定，例如静物、人像、街景、穿搭、花束和演出场面。",
      },
      {
        question: "生成结果会保留原始主体吗？",
        answer: "提示词会要求保留主体和可辨认的排列关系，但专色、颗粒和错位图层可能改变照片细节。",
      },
      {
        question: "需要自己写 Risograph 提示词吗？",
        answer: "不需要。Berryon 会自动应用孔版印刷方向。请只使用自己拥有或获准编辑的照片。",
      },
    ],
    seo: {
      title: "AI 孔版印刷 / Risograph 生成器 | Berryon",
      description:
        "上传照片，用荧光专色油墨、网点颗粒和套印错位生成孔版印刷成片，视觉语言不同于复古海报。",
    },
  },
  "ai-cyanotype-generator": {
    title: "AI 蓝晒生成器",
    description: "上传一张照片，把它转成普鲁士蓝、纸纹和紫外晒印层次构成的氰版摄影（蓝晒）光影图。",
    primaryKeyword: "蓝晒生成器",
    faqs: [
      {
        question: "AI 蓝晒生成器如何使用？",
        answer:
          "上传照片即可生成一版普鲁士蓝氰版摄影效果，蓝晒方向会自动应用，满意后可继续在 Berryon 画布编辑。",
      },
      {
        question: "蓝晒和复古海报有什么不同？",
        answer:
          "复古海报偏向中世纪胶印配色和图形化标题。蓝晒是 19 世纪摄影工艺：普鲁士蓝底、纸纹和浅色剪影，不是荧光孔版油墨。",
      },
      {
        question: "什么照片适合转成蓝晒效果？",
        answer:
          "轮廓清晰、剪影易读的照片效果更稳定，例如蕾丝、建筑、蕨类、叶片、贝壳、玻璃器皿、侧影人像和植物平铺。",
      },
      {
        question: "生成结果会保留原始主体吗？",
        answer: "提示词会要求保留主体和剪影关系，但化学冲洗和光影图对比可能改变照片细节。",
      },
      {
        question: "需要自己写蓝晒提示词吗？",
        answer: "不需要。Berryon 会自动应用氰版摄影方向。请只使用自己拥有或获准编辑的照片。",
      },
    ],
    seo: {
      title: "AI 蓝晒生成器 – 照片转氰版摄影风格 | Berryon",
      description: "上传照片，用普鲁士蓝、纸纹和剪影层次生成蓝晒光影图，视觉语言不同于复古海报。",
    },
  },
  "ai-stipple-generator": {
    title: "AI 点绘生成器",
    description:
      "上传一张照片，把它转成纸面上的古典墨点点绘 / 点彩，用点的疏密塑造明暗并保留主体。",
    primaryKeyword: "点绘生成器",
    faqs: [
      {
        question: "AI 点绘生成器如何使用？",
        answer:
          "上传照片即可生成一版点绘 / 点彩效果，墨点方向会自动应用，满意后可继续在 Berryon 画布编辑。",
      },
      {
        question: "点绘和孔版印刷、蓝晒、复古海报有什么不同？",
        answer:
          "孔版印刷使用荧光专色和套印错位。蓝晒是普鲁士蓝光影图。复古海报偏向中世纪胶印配色。点绘是纸上的古典墨点，用密度当明暗。",
      },
      {
        question: "什么照片适合转成点绘效果？",
        answer:
          "主体明确、边缘易读的照片效果更稳定，例如人像特写、运动鞋、咖啡馆静物、城市夜灯、野生动物和腕表。",
      },
      {
        question: "生成结果会保留原始主体吗？",
        answer: "提示词会要求保留主体和可辨认的排列关系，但墨点密度和纸纹可能改变照片细节。",
      },
      {
        question: "需要自己写点绘提示词吗？",
        answer: "不需要。Berryon 会自动应用点绘方向。请只使用自己拥有或获准编辑的照片。",
      },
    ],
    seo: {
      title: "AI 点绘 / 点彩生成器 – 照片转点描风格 | Berryon",
      description:
        "上传照片，用墨点疏密生成点绘 / 点彩成片。这是 AI 点绘生成器，视觉语言不同于孔版印刷、蓝晒和复古海报。",
    },
  },
  "ai-woodcut-generator": {
    title: "AI 木刻生成器",
    description:
      "上传一张照片，把它转成米色纸上的古典木刻 / 凸版版画，用刻刀线条、交叉排线和木纹墨色塑造明暗并保留主体。",
    primaryKeyword: "木刻生成器",
    faqs: [
      {
        question: "AI 木刻生成器如何使用？",
        answer:
          "上传照片即可生成一版木刻 / 凸版版画效果，刻线方向会自动应用，满意后可继续在 Berryon 画布编辑。",
      },
      {
        question: "木刻和点绘、蓝晒、孔版印刷、复古海报有什么不同？",
        answer:
          "点绘用墨点密度当明暗。蓝晒是普鲁士蓝光影图。孔版印刷使用荧光专色和套印错位。复古海报偏向中世纪胶印配色。木刻是古典凸版：粗刻刀线条和木纹墨色印在米色纸上。",
      },
      {
        question: "什么照片适合转成木刻效果？",
        answer:
          "主体明确、边缘易读的照片效果更稳定，例如海岸灯塔、陶壶静物、摩托车盔、野生动物、打字机和帆船。",
      },
      {
        question: "生成结果会保留原始主体吗？",
        answer: "提示词会要求保留主体和可辨认的排列关系，但刻线排线和纸纹可能改变照片细节。",
      },
      {
        question: "需要自己写木刻提示词吗？",
        answer: "不需要。Berryon 会自动应用木刻方向。请只使用自己拥有或获准编辑的照片。",
      },
    ],
    seo: {
      title: "AI 木刻生成器 – 照片转凸版版画 | Berryon",
      description:
        "上传照片，用刻刀线条和木纹墨色生成木刻 / 凸版版画成片。这是 AI 木刻生成器，视觉语言不同于点绘、蓝晒、孔版印刷和复古海报。",
    },
  },
  "ai-etching-generator": {
    title: "AI 蚀刻 / 铜版画生成器",
    description:
      "上传一张照片，把它转成米色纸上的古典凹版蚀刻 / 铜版画，用细针线、交叉排线和擦版版调塑造明暗并保留主体。",
    primaryKeyword: "蚀刻生成器",
    faqs: [
      {
        question: "AI 蚀刻生成器如何使用？",
        answer:
          "上传照片即可生成一版凹版蚀刻 / 铜版画效果，酸蚀细线方向会自动应用，满意后可继续在 Berryon 画布编辑。",
      },
      {
        question: "蚀刻和木刻、激光雕刻、点绘、蓝晒、孔版印刷有什么不同？",
        answer:
          "木刻是凸版：粗刻刀线条和木纹墨色。激光雕刻是机刻营销效果，不是擦过的铜版。点绘用墨点密度当明暗。蓝晒是普鲁士蓝光影图。孔版印刷使用荧光专色。蚀刻生成器是古典凹版：细针 / 酸蚀铜版线、交叉排线和版调印在米色纸上。这里的照片转蚀刻指版画，不是工业金属件化学蚀刻。",
      },
      {
        question: "什么照片适合转成蚀刻效果？",
        answer:
          "主体明确、边缘易读的照片效果更稳定，例如野生动物特写、哥特建筑、乐器、蒸汽机车、兰花和文具静物。",
      },
      {
        question: "生成结果会保留原始主体吗？",
        answer: "提示词会要求保留主体和可辨认的排列关系，但酸蚀排线和版调可能改变照片细节。",
      },
      {
        question: "需要自己写蚀刻提示词吗？",
        answer: "不需要。Berryon 会自动应用凹版蚀刻方向。请只使用自己拥有或获准编辑的照片。",
      },
    ],
    seo: {
      title: "AI 蚀刻生成器 – 照片转凹版 / 铜版画 | Berryon",
      description:
        "上传照片，用细针线和版调生成蚀刻 / 铜版画成片。这是 AI 蚀刻生成器，把照片转成蚀刻，视觉语言不同于木刻、激光雕刻、点绘、蓝晒和孔版印刷。",
    },
  },
  "cut-paper-collage-maker": {
    title: "AI 极简解构拼贴生成器",
    description:
      "上传一张照片，提取少量标志性元素，用克制色块、纸张纹理、干刷笔触和大量留白重新构成极简拼贴。",
    primaryKeyword: "极简解构拼贴",
    faqs: [
      {
        question: "AI 极简解构拼贴生成器如何使用？",
        answer:
          "上传一张图片后，Berryon 会提取少量标志性元素，删除次要背景，再用纸片和干刷色块重新构成主体。",
      },
      {
        question: "什么照片最适合？",
        answer: "主体明确、轮廓清楚的人像、风景、宠物或静物照片通常效果最好。",
      },
      {
        question: "它和普通照片拼图一样吗？",
        answer:
          "不一样。它不会把多张照片排列在一起，而是把一张照片转成大幅留白的极简解构纸艺作品。",
      },
      {
        question: "转绘会保留所有细节吗？",
        answer: "不会。它会主动删除大部分细节，只保留少数有辨识度的形状、颜色和空间关系。",
      },
      {
        question: "可以上传自己的照片吗？",
        answer: "可以。请只上传你拥有或有权编辑的图片；生成需要登录并消耗 Berryon 点数。",
      },
    ],
    seo: {
      title: "AI 极简解构拼贴生成器 | Berryon",
      description: "把照片在线转成少量色块、纸张纹理、干刷笔触和大幅留白构成的极简解构拼贴。",
    },
  },
};
