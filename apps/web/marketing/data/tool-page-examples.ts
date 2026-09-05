import type { MarketingLocale } from "../lib/i18n";

type LocalizedText = {
  en: string;
  "zh-CN"?: string;
  ja?: string;
  ko?: string;
};

type RawExample = {
  afterAlt: string;
  afterSrc: string;
  beforeAlt: string;
  beforeSrc: string;
  note: LocalizedText;
  title: LocalizedText;
};

type RawExampleSection = {
  afterLabel: LocalizedText;
  beforeLabel: LocalizedText;
  body: LocalizedText;
  eyebrow: LocalizedText;
  examples: RawExample[];
  title: LocalizedText;
};

type RawGalleryExample = {
  alt: string;
  note: LocalizedText;
  src: string;
  structure: LocalizedText;
  title: LocalizedText;
};

type RawGallerySection = {
  body: LocalizedText;
  examples: RawGalleryExample[];
  title: LocalizedText;
};

export type ToolPageExample = {
  afterAlt: string;
  afterSrc: string;
  beforeAlt: string;
  beforeSrc: string;
  note: string;
  title: string;
};

export type ToolPageExampleSection = {
  afterLabel: string;
  beforeLabel: string;
  body: string;
  eyebrow: string;
  examples: ToolPageExample[];
  title: string;
};

export type ToolPageGallerySection = {
  body: string;
  examples: Array<{
    alt: string;
    note: string;
    src: string;
    structure: string;
    title: string;
  }>;
  title: string;
};

const sections: Record<string, RawExampleSection> = {
  "ai-background-remover": {
    eyebrow: {
      en: "BACKGROUND REMOVER EXAMPLES",
      "zh-CN": "背景移除示例",
    },
    title: {
      en: "AI background remover examples for products, portraits, and objects.",
      "zh-CN": "商品、人像和物体都应该能直接看 before / after。",
    },
    body: {
      en: "Use the slider to compare the original upload with a clean cutout on a transparent-style checkerboard.",
      "zh-CN": "拖动对比组件，查看原图和移除背景后的透明棋盘格效果。",
    },
    beforeLabel: { en: "ORIGINAL", "zh-CN": "原图" },
    afterLabel: { en: "CUTOUT", "zh-CN": "抠图" },
    examples: [
      {
        title: { en: "Product photo cutout", "zh-CN": "商品图抠图" },
        note: {
          en: "Separates the bottle from a flat studio background while keeping the label and product edge readable.",
          "zh-CN": "把瓶身从棚拍背景中分离出来，同时保留标签和产品边缘的可读性。",
        },
        beforeSrc: "/background-remover/product-original.webp",
        beforeAlt: "Original product photo before AI background removal",
        afterSrc: "/background-remover/product-cutout.webp",
        afterAlt: "Product cutout after AI background removal",
      },
      {
        title: { en: "Portrait background removal", "zh-CN": "人像背景移除" },
        note: {
          en: "Keeps the people usable for profile images, posters, and campaign layouts without a busy backdrop.",
          "zh-CN": "把人物从背景中分离，方便继续用于头像、海报和营销版式。",
        },
        beforeSrc: "/background-remover/portrait-original.webp",
        beforeAlt: "Original portrait before AI background removal",
        afterSrc: "/background-remover/portrait-cutout.webp",
        afterAlt: "Portrait cutout after AI background removal",
      },
      {
        title: { en: "Beauty device cutout", "zh-CN": "美容电器抠图" },
        note: {
          en: "Turns a finished lifestyle scene into a reusable product asset for listings, ads, and new layouts.",
          "zh-CN": "把完成的生活方式商品图变成可复用产品素材，继续用于商品页、广告和新构图。",
        },
        beforeSrc: "/home-capabilities/background-removal-before.webp",
        beforeAlt: "Coral hair dryer in a bathroom product scene before background removal",
        afterSrc: "/home-capabilities/background-removal-after.webp",
        afterAlt: "Transparent coral hair dryer cutout after background removal",
      },
    ],
  },
  "ai-watermark-remover": {
    eyebrow: { en: "OWNED IMAGE CLEANUP EXAMPLES", "zh-CN": "自有图片清理示例" },
    title: {
      en: "Use real watermark patterns: diagonal overlays and corner AI labels.",
      "zh-CN": "用真正的水印形态：斜向防盗水印和角落 AI 标识。",
    },
    body: {
      en: "These examples show the kinds of watermarks users actually encounter: internal anti-leak overlays, AI-generated corner badges, and preview-only export marks. Only use this workflow for images you own or have permission to edit.",
      "zh-CN":
        "这些示例对应真实会遇到的水印：后台斜向防盗水印、AI 生图角标、导出预览水印。只用于你拥有或有权编辑的图片。",
    },
    beforeLabel: { en: "WATERMARKED", "zh-CN": "有水印" },
    afterLabel: { en: "CLEANED", "zh-CN": "清理后" },
    examples: [
      {
        title: { en: "Diagonal anti-leak watermark", "zh-CN": "斜向防盗水印" },
        note: {
          en: "Common in OM and admin backends: repeated account, timestamp, or internal-preview text across the screen.",
          "zh-CN": "常见于 OM 和后台系统：把账号、时间戳或内部预览文字斜向重复盖在画面上。",
        },
        beforeSrc: "/tool-examples/watermark-om-dashboard-before.svg",
        beforeAlt: "Dashboard screenshot with diagonal anti-leak watermark before cleanup",
        afterSrc: "/tool-examples/watermark-om-dashboard-after.svg",
        afterAlt: "Dashboard screenshot after diagonal anti-leak watermark cleanup",
      },
      {
        title: { en: "Portrait AI corner badge", "zh-CN": "肖像图 AI 角标" },
        note: {
          en: "Portraits and generated lifestyle shots often carry a small AI label in the corner. The cleanup should rebuild only the covered background.",
          "zh-CN":
            "肖像写真和生活方式生成图常会在角落带“AI generated / AI 生图”标识，清理时只重建被遮挡背景。",
        },
        beforeSrc: "/tool-examples/watermark-ai-badge-before.svg",
        beforeAlt: "Portrait photo with AI generated corner badge before cleanup",
        afterSrc: "/tool-examples/watermark-ai-badge-after.svg",
        afterAlt: "Portrait photo after AI generated corner badge cleanup",
      },
      {
        title: { en: "Product preview watermark", "zh-CN": "商品图预览水印" },
        note: {
          en: "For owned product proofs and export previews, repeated marks should disappear without changing packaging edges or labels.",
          "zh-CN": "自有商品预览图或导出图里的重复水印，应在不改包装边缘和标签的前提下消失。",
        },
        beforeSrc: "/tool-examples/watermark-export-preview-before.svg",
        beforeAlt: "Product photo with repeated preview-only watermark before cleanup",
        afterSrc: "/tool-examples/watermark-export-preview-after.svg",
        afterAlt: "Product photo after repeated preview-only watermark cleanup",
      },
    ],
  },
  "ai-image-upscaler": {
    eyebrow: { en: "UPSCALER EXAMPLES", "zh-CN": "图片放大示例" },
    title: {
      en: "The real question is whether detail improves, not whether the file gets bigger.",
      "zh-CN": "关键不是文件变大，而是细节是否真的变好。",
    },
    body: {
      en: "Compare soft source images with sharper candidates, then inspect faces, labels, edges, and small type before export.",
      "zh-CN": "对比模糊源图和增强结果，导出前重点看人脸、标签、边缘和小字。",
    },
    beforeLabel: { en: "SOFT", "zh-CN": "模糊源图" },
    afterLabel: { en: "UPSCALED", "zh-CN": "增强后" },
    examples: [
      {
        title: { en: "Product label recovery", "zh-CN": "商品标签增强" },
        note: {
          en: "Useful when the chosen product shot is right but the export needs cleaner label edges.",
          "zh-CN": "适合方向已经选定，但导出前需要更清晰的标签边缘。",
        },
        beforeSrc: "/tool-examples/upscaler-product-before.webp",
        beforeAlt: "Soft product image before AI upscaling",
        afterSrc: "/tool-examples/upscaler-product-after.webp",
        afterAlt: "Sharper product image after AI upscaling",
      },
      {
        title: { en: "Portrait detail check", "zh-CN": "人像细节检查" },
        note: {
          en: "Upscaling can invent skin and hair texture, so the face needs a closer review than the background.",
          "zh-CN": "放大可能推断皮肤和头发纹理，因此人脸要比背景更仔细检查。",
        },
        beforeSrc: "/tool-examples/upscaler-portrait-before.webp",
        beforeAlt: "Soft portrait before AI upscaling",
        afterSrc: "/tool-examples/upscaler-portrait-after.webp",
        afterAlt: "Sharper portrait after AI upscaling",
      },
      {
        title: { en: "Candle packshot recovery", "zh-CN": "香氛蜡烛商品图增强" },
        note: {
          en: "A 384 × 288 source is upscaled four times so glass ribs, paper fibers, and product edges can be checked before export.",
          "zh-CN": "把 384 × 288 源图做四倍超分，导出前检查玻璃纹理、纸纤维和商品边缘。",
        },
        beforeSrc: "/home-capabilities/upscale-before.webp",
        beforeAlt: "Low-resolution candle packshot before AI upscaling",
        afterSrc: "/home-capabilities/upscale-after.webp",
        afterAlt: "The same candle packshot after four-times AI upscaling",
      },
    ],
  },
  "ai-logo-generator": {
    eyebrow: { en: "LOGO DIRECTION EXAMPLES", "zh-CN": "Logo 方向示例" },
    title: {
      en: "Logo examples should be real marks, not ad layouts.",
      "zh-CN": "Logo 示例应该是真正的标志方向，不是广告画面。",
    },
    body: {
      en: "Start with a concrete brand brief, choose the logo type, then generate one mark or wordmark direction that can be rebuilt as vector artwork.",
      "zh-CN": "先写清楚品牌 brief，再选择 Logo 类型，产出一版可以继续矢量重建的标志或字标方向。",
    },
    beforeLabel: { en: "BRIEF", "zh-CN": "Brief" },
    afterLabel: { en: "DIRECTION", "zh-CN": "方向" },
    examples: [
      {
        title: { en: "Modular geometric wordmark", "zh-CN": "模块几何字标" },
        note: {
          en: "A B2B mark should rely on repeatable geometry, spacing, and a readable wordmark instead of decorative mockups.",
          "zh-CN": "B2B 标志要靠可复用几何、留白和清晰字标成立，而不是靠装饰性样机。",
        },
        beforeSrc: "/tool-examples/logo-modular-before.svg",
        beforeAlt: "Modular geometric wordmark brief",
        afterSrc: "/tool-examples/logo-modular-after.svg",
        afterAlt: "Modular geometric wordmark logo direction",
      },
      {
        title: { en: "Monoline constructed wordmark", "zh-CN": "单线构造字标" },
        note: {
          en: "Typography-led logos need custom stroke rhythm and clear letterforms, not a random font render.",
          "zh-CN": "字体型 Logo 需要有定制笔画节奏和清晰字形，不能只是随机字体渲染。",
        },
        beforeSrc: "/tool-examples/logo-monoline-before.svg",
        beforeAlt: "Monoline constructed wordmark brief",
        afterSrc: "/tool-examples/logo-monoline-after.svg",
        afterAlt: "Monoline constructed wordmark logo direction",
      },
      {
        title: { en: "Storybook silhouette mark", "zh-CN": "故事剪影标志" },
        note: {
          en: "A symbolic logo should stay simple enough to survive favicon, packaging, and monochrome use.",
          "zh-CN": "符号型 Logo 要足够简单，才能在 favicon、包装和单色场景里继续成立。",
        },
        beforeSrc: "/tool-examples/logo-storybook-before.svg",
        beforeAlt: "Storybook silhouette logo brief",
        afterSrc: "/tool-examples/logo-storybook-after.svg",
        afterAlt: "Storybook silhouette logo direction",
      },
    ],
  },
  "photo-to-cartoon": {
    eyebrow: { en: "PHOTO TO CARTOON EXAMPLES", "zh-CN": "照片转卡通示例" },
    title: {
      en: "Three people, three scenes, three cartoon styles you can tell apart at a glance.",
      "zh-CN": "三个真人、三个场景、三种一眼能分开的卡通风格。",
    },
    body: {
      en: "Chibi changes proportions, retro comics use ink and halftone, and claymation rebuilds the whole scene as a physical miniature.",
      "zh-CN": "Q 版改变头身比例，美漫依靠粗墨线和网点，黏土定格则把整个场景重做成手工微缩模型。",
    },
    beforeLabel: { en: "PHOTO", "zh-CN": "照片" },
    afterLabel: { en: "CARTOON", "zh-CN": "卡通" },
    examples: [
      {
        title: { en: "Chibi social avatar", "zh-CN": "Q 版社媒头像" },
        note: {
          en: "An oversized head, compact shoulders, and sticker-like contours create a playful avatar while preserving the key face and outfit cues.",
          "zh-CN": "用夸张头身比、紧凑肩线和贴纸轮廓做成 Q 版头像，同时保留关键五官和服装特征。",
        },
        beforeSrc: "/tool-examples/cartoon-woman-studio-before.webp",
        beforeAlt: "Studio close-up portrait before chibi conversion",
        afterSrc: "/tool-examples/cartoon-woman-studio-after-chibi.webp",
        afterAlt: "Studio portrait redrawn as a chibi social avatar",
      },
      {
        title: { en: "Retro comic city scene", "zh-CN": "复古美漫城市场景" },
        note: {
          en: "Heavy ink, halftone dots, and hard color blocks turn both the person and coffee-shop street into a printed comic panel.",
          "zh-CN": "用粗墨线、印刷网点和硬朗色块，把人物与咖啡店街景一起变成复古漫画分镜。",
        },
        beforeSrc: "/tool-examples/cartoon-man-city-before.webp",
        beforeAlt: "City coffee-shop portrait before retro comic conversion",
        afterSrc: "/tool-examples/cartoon-man-city-after-comic.webp",
        afterAlt: "City portrait redrawn as a retro comic panel",
      },
      {
        title: { en: "Claymation coastal walk", "zh-CN": "黏土定格海边全身" },
        note: {
          en: "Visible clay texture, hand-shaped curls, and a miniature coastal set make the full-body scene feel physically crafted.",
          "zh-CN": "可见的黏土纹理、手捏卷发和微缩海岸布景，让整个全身场景呈现真实手作感。",
        },
        beforeSrc: "/tool-examples/cartoon-woman-coast-before.webp",
        beforeAlt: "Full-body coastal lifestyle photo before claymation conversion",
        afterSrc: "/tool-examples/cartoon-woman-coast-after-clay.webp",
        afterAlt: "Coastal lifestyle photo rebuilt as clay stop-motion animation",
      },
    ],
  },
  "cut-paper-collage-maker": {
    eyebrow: { en: "CUT PAPER COLLAGE EXAMPLES", "zh-CN": "极简解构拼贴示例" },
    title: {
      en: "Keep the signature. Remove almost everything else.",
      "zh-CN": "保留最有辨识度的元素，其余全部留白。",
    },
    body: {
      en: "Each pair uses two separate images: the original above and the AI reduction below. A few shapes, one restrained palette, and generous negative space keep the subject recognizable.",
      "zh-CN":
        "每组都是两张独立图片：上方直接展示原图，下方展示 AI 解构结果。只用少量形状、克制配色和大量留白保留主体辨识度。",
    },
    beforeLabel: { en: "ORIGINAL", "zh-CN": "原图" },
    afterLabel: { en: "AI CUT PAPER", "zh-CN": "AI 极简拼贴" },
    // Original photos: Pexels IDs 38290951, 34172424, 35536955, 37544024, 17228051, 24604400.
    examples: [
      {
        title: { en: "Monochrome fashion portrait", "zh-CN": "黑白时装肖像" },
        note: {
          en: "The face angle, raised glove, tailoring, and pole survive while the entire street disappears.",
          "zh-CN": "只留下脸部角度、抬起的手套、西装和立柱，街景被全部删除。",
        },
        beforeSrc: "/cut-paper-collage/editorial-original.webp",
        beforeAlt: "Black and white fashion portrait before minimalist cut paper conversion",
        afterSrc: "/cut-paper-collage/editorial-after.webp",
        afterAlt: "Fashion portrait reduced to a sparse cut paper collage",
      },
      {
        title: { en: "Warm cafe portrait", "zh-CN": "暖调咖啡馆肖像" },
        note: {
          en: "Face, folded arms, watch, and one walnut block are enough to hold the original mood.",
          "zh-CN": "人物面部、叠放的手臂、手表和一块木色就足以保留原始氛围。",
        },
        beforeSrc: "/cut-paper-collage/cafe-original.webp",
        beforeAlt: "Woman resting at a cafe before minimalist cut paper conversion",
        afterSrc: "/cut-paper-collage/cafe-after.webp",
        afterAlt: "Cafe portrait reduced to a sparse cut paper collage",
      },
      {
        title: { en: "Seaside fashion story", "zh-CN": "海边时装故事" },
        note: {
          en: "The jacket, skirt, pose, and one sea line carry the whole fashion story.",
          "zh-CN": "只用夹克、长裙、姿势和一条海平线承载整个时装故事。",
        },
        beforeSrc: "/cut-paper-collage/coast-original.webp",
        beforeAlt: "Seaside fashion photograph before minimalist cut paper conversion",
        afterSrc: "/cut-paper-collage/coast-after.webp",
        afterAlt: "Seaside fashion scene reduced to a sparse cut paper collage",
      },
      {
        title: { en: "Mountain travel memory", "zh-CN": "山谷旅行记忆" },
        note: {
          en: "Two dark ridges, a lake strip, and two cloud marks replace the full landscape.",
          "zh-CN": "两块深色山脊、一条湖面和两笔云层取代完整风景。",
        },
        beforeSrc: "/cut-paper-collage/alpine-original.webp",
        beforeAlt: "Mountain and lake photograph before minimalist cut paper conversion",
        afterSrc: "/cut-paper-collage/alpine-after.webp",
        afterAlt: "Mountain landscape reduced to a sparse cut paper collage",
      },
      {
        title: { en: "Coffee and roses", "zh-CN": "咖啡与玫瑰" },
        note: {
          en: "One glass, three roses, and a cream paper plane distill the entire still life.",
          "zh-CN": "一只玻璃杯、三朵玫瑰和一块米色纸面概括整个静物场景。",
        },
        beforeSrc: "/cut-paper-collage/still-life-original.webp",
        beforeAlt: "Iced coffee and roses still life before minimalist cut paper conversion",
        afterSrc: "/cut-paper-collage/still-life-after.webp",
        afterAlt: "Coffee and roses reduced to a sparse cut paper collage",
      },
      {
        title: { en: "Misty forest path", "zh-CN": "雾中森林小径" },
        note: {
          en: "The untouched paper becomes fog; only the path, two trees, and moss blocks remain.",
          "zh-CN": "空白纸面直接成为雾，只保留小径、两棵树和几块苔绿色。",
        },
        beforeSrc: "/cut-paper-collage/forest-original.webp",
        beforeAlt: "Misty forest path before minimalist cut paper conversion",
        afterSrc: "/cut-paper-collage/forest-after.webp",
        afterAlt: "Misty forest path reduced to a sparse cut paper collage",
      },
    ],
  },
};

const gallerySections: Record<string, RawGallerySection> = {
  "ai-character-sheet-generator": {
    title: {
      en: "Six more character-sheet structures.",
      "zh-CN": "再看六种不同的角色设定表结构。",
    },
    body: {
      en: "The right sheet depends on what must stay consistent: a face, costume, creature anatomy, mechanical construction, mascot silhouette, or frame-by-frame motion.",
      "zh-CN":
        "设定表应该围绕真正需要保持一致的内容来设计：脸、服装、生物解剖、机械结构、吉祥物轮廓，或逐帧动作。",
    },
    examples: [
      {
        src: "/character-sheet-examples/actor-continuity.webp",
        alt: "Photorealistic actor continuity sheet with master portrait, profiles, expressions, wardrobe, and color palette",
        title: { en: "Photoreal actor continuity", "zh-CN": "真人角色连续性" },
        structure: {
          en: "Master portrait + profiles + expressions + wardrobe",
          "zh-CN": "主肖像 + 侧面 + 表情 + 服装",
        },
        note: {
          en: "Useful when the same performer must keep facial details, clothing, and neutral-light references across multiple shots.",
          "zh-CN": "适合真人角色在多个镜头中保持五官、服装与中性光照参考一致。",
        },
      },
      {
        src: "/character-sheet-examples/fantasy-ranger.webp",
        alt: "Anime fantasy ranger character sheet with turnaround, action poses, equipment, expressions, and palette",
        title: { en: "Anime game character", "zh-CN": "动漫游戏角色" },
        structure: {
          en: "Turnaround + action poses + equipment loadout",
          "zh-CN": "转面 + 动作姿势 + 装备拆分",
        },
        note: {
          en: "Combines static views with combat poses and separate equipment so an illustrator or animator can reuse the design.",
          "zh-CN": "把静态转面、战斗动作和装备拆分放在一起，方便插画与动画继续复用。",
        },
      },
      {
        src: "/character-sheet-examples/nonhuman-creature.webp",
        alt: "Non-human forest creature design sheet with orthographic views, movement, anatomy, scale, and palette",
        title: { en: "Non-human creature design", "zh-CN": "非人类生物设计" },
        structure: {
          en: "Orthographic views + movement + anatomy + scale",
          "zh-CN": "正交视图 + 运动 + 解剖 + 尺度",
        },
        note: {
          en: "A creature sheet needs gait, wing or membrane behavior, anatomy close-ups, and scale instead of human facial expressions.",
          "zh-CN": "生物设定更需要步态、翼膜运动、解剖细节和尺度，而不是套用人类表情模板。",
        },
      },
      {
        src: "/character-sheet-examples/courier-robot.webp",
        alt: "Courier robot model sheet with orthographic views, exploded components, articulation, and materials",
        title: { en: "Robot construction sheet", "zh-CN": "机器人结构设定" },
        structure: {
          en: "Orthographic views + exploded parts + articulation",
          "zh-CN": "正交视图 + 零件爆炸图 + 关节范围",
        },
        note: {
          en: "Mechanical characters benefit from component breakdowns, joint limits, and material references more than expression studies.",
          "zh-CN": "机械角色更需要零件拆解、关节活动范围和材质参考，而不是表情研究。",
        },
      },
      {
        src: "/character-sheet-examples/brand-mascot.webp",
        alt: "Cloud-shaped tea mascot style sheet with emotions, actions, turnaround, small-size test, shape rules, and colors",
        title: { en: "Brand mascot style guide", "zh-CN": "品牌吉祥物规范" },
        structure: {
          en: "Emotions + actions + small-size test + shape rules",
          "zh-CN": "表情 + 动作 + 小尺寸测试 + 造型规则",
        },
        note: {
          en: "Mascots need a repeatable silhouette, controlled expressions, and a version that still reads at icon size.",
          "zh-CN": "吉祥物要固定轮廓与表情边界，并确保缩小到图标尺寸后依然清楚。",
        },
      },
      {
        src: "/character-sheet-examples/pixel-raccoon.webp",
        alt: "Pixel-art raccoon engineer sprite sheet with directions, walk cycle, action frames, expressions, scale test, and palette",
        title: { en: "Pixel game sprite sheet", "zh-CN": "像素游戏角色帧表" },
        structure: {
          en: "Directions + walk cycle + action frames + scale test",
          "zh-CN": "方向 + 行走循环 + 动作帧 + 尺度测试",
        },
        note: {
          en: "Sprite sheets need aligned baselines, repeatable frame timing, a limited palette, and silhouettes that survive at game scale.",
          "zh-CN": "Sprite Sheet 要统一基线与帧节奏，限制配色，并确保角色缩到游戏尺寸后仍然清楚。",
        },
      },
    ],
  },
};

export function getToolPageExampleSection(slug: string, locale: MarketingLocale) {
  const section = sections[slug];
  if (!section) return null;

  return {
    afterLabel: localize(section.afterLabel, locale),
    beforeLabel: localize(section.beforeLabel, locale),
    body: localize(section.body, locale),
    eyebrow: localize(section.eyebrow, locale),
    examples: section.examples.map((example) => ({
      ...example,
      note: localize(example.note, locale),
      title: localize(example.title, locale),
    })),
    title: localize(section.title, locale),
  } satisfies ToolPageExampleSection;
}

export function getToolPageGallerySection(slug: string, locale: MarketingLocale) {
  const section = gallerySections[slug];
  if (!section) return null;

  return {
    body: localize(section.body, locale),
    examples: section.examples.map((example) => ({
      ...example,
      note: localize(example.note, locale),
      structure: localize(example.structure, locale),
      title: localize(example.title, locale),
    })),
    title: localize(section.title, locale),
  } satisfies ToolPageGallerySection;
}

function localize(text: LocalizedText, locale: MarketingLocale) {
  return text[locale] ?? text.en;
}
