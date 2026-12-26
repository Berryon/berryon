import { MARKETING_BILLING } from "../../lib/format-usd";
import { MARKETING_PRICES as PRICES } from "../../lib/marketing-price";
import type { MarketingToolPage } from "../schemas";

type ToolPageCopy = Pick<MarketingToolPage, "description" | "faqs" | "primaryKeyword" | "title"> & {
  seo: Pick<MarketingToolPage["seo"], "description" | "title">;
};

export const zhToolPageCopy: Record<string, ToolPageCopy> = {
  "ai-age-filter": {
    title: "AI 年龄滤镜",
    description:
      "上传成年人的肖像，用自己的话描述想要的年轻或年长效果，参考同一个人和场景生成创意年龄变化图片。",
    primaryKeyword: "AI 年龄滤镜",
    faqs: [
      {
        question: "可以自己决定变年轻或变老多少吗？",
        answer:
          "可以。直接在可编辑的提示词中描述成年年龄范围或想看到的外貌变化。模型会理解这些指示；如果效果不合适，可以检查并调整措辞。",
      },
      {
        question: "这能预测一个人真实衰老后的样子吗？",
        answer:
          "不能。这是创意图片编辑，不是真实预测、身份验证或法医复原。五官、发型、衣服和背景可能产生偏差，需要人工检查。",
      },
      {
        question: "生成需要登录或余额吗？",
        answer:
          "需要。上传预览只在本地完成，生成年龄变化图片则需要登录并使用账户余额。请仅使用自己拥有或获准编辑的成年人肖像。",
      },
    ],
    seo: {
      title: "AI 年龄滤镜 – 成人肖像变年轻或变老 | Berryon",
      description:
        "上传成年人肖像，自由描述年轻或年长效果，生成创意年龄变化图片。提供可编辑提示词和可视示例；生成需要登录和余额。",
    },
  },
  "bald-filter": {
    title: "光头滤镜",
    description:
      "上传成年人肖像，预览光头效果，同时保留同一个人、衣服、构图和背景。这是创意编辑，不是脱发预测。",
    primaryKeyword: "光头滤镜",
    faqs: [
      {
        question: "不剃头也能看自己光头的样子吗？",
        answer:
          "可以。上传清晰的成年人肖像，生成一张光头效果图。它是创意预览，不是真实剃头后的照片，也不预测未来脱发。",
      },
      {
        question: "会保留我的五官、衣服和背景吗？",
        answer:
          "默认指令会保留同一个人、表情、姿势、衣服、构图和背景。去掉头发仍可能改变头型、光线和面部比例，请检查结果。",
      },
      {
        question: "女性和各种发质都能用吗？",
        answer:
          "任何成年人肖像都可以尝试，但效果会不同。短发或细软发通常更干净；长发或卷发可能留下发茬、斑块或不同的发际线。",
      },
      {
        question: "生成需要登录或余额吗？",
        answer:
          "需要。上传预览只在本地完成，生成编辑图需要登录并使用账户余额。请只使用自己拥有或获准编辑的照片。",
      },
      {
        question: "可以上传别人的照片吗？",
        answer:
          "必须获得对方许可。不要上传公众人物、明星或儿童照片。如果照片未通过 likeness 审核，provider 可能会拒绝。",
      },
      {
        question: "这是医疗或脱发预测工具吗？",
        answer: "不是。它只是示意性的图片编辑，不是医疗评估、脱发预测或身份验证。",
      },
    ],
    seo: {
      title: "光头滤镜 – 预览自己光头的样子 | Berryon",
      description:
        "在线 AI 光头滤镜：上传成年人肖像即可预览光头造型，尽量保留原本五官、服装、构图与背景。提供真实前后示例与可编辑提示词，生成需要登录并有余额。",
    },
  },
  "ai-hair-color-changer": {
    title: "AI 换发色",
    description:
      "上传成年人肖像，预览新发色，同时保留同一个人、发型、衣服、构图和背景。这是创意预览，不是染发模拟，也不等同于沙龙效果。",
    primaryKeyword: "ai 换发色",
    faqs: [
      {
        question: "不染发也能看自己换发色的效果吗？",
        answer:
          "可以。上传清晰的成年人肖像，生成一张只改发色的效果图。它是创意预览，不是真实染发后的照片，也不预测具体染发产品的效果。",
      },
      {
        question: "五官、发型和背景会保持不变吗？",
        answer:
          "默认指令保留同一个人、表情、肤色、姿势、衣服、构图、光线和背景，并保持发型、长度和分缝不变。发色会改变发丝受光的方式，请检查发际线和高光。",
      },
      {
        question: "一次能试几个颜色？",
        answer:
          "一张图对应一个颜色，但提示词可编辑：写出想要的色号，生成后再换成另一个色号重跑。把结果保存在同一个画布项目里，就能当作发色方案板比较。",
      },
      {
        question: "深色头发或已染过的头发能用吗？",
        answer:
          "可以尝试，但效果会有差异。很深的头发染浅好几个色阶，或重度挑染染深，可能丢失发丝细节或显得偏平。作为参考前请先检查结果。",
      },
      {
        question: "需要账号和余额吗？",
        answer:
          "需要。上传预览是本地行为，但生成图片需要登录并使用账户余额。请只使用你拥有或获准编辑的照片。",
      },
      {
        question: "可以上传别人的照片吗？",
        answer:
          "仅限获得本人许可的情况。不要上传公众人物、明星或儿童照片。模型商可能会拒绝未通过相似度审核的照片。",
      },
    ],
    seo: {
      title: "AI 换发色：用自己的照片试新发色 | Berryon",
      description:
        "上传成年人肖像照片，在线预览不同新发色，同时保留同一张脸、发型、服装与背景。支持编辑提示词，含真实前后示例，生成需使用账户余额。",
    },
  },
  "buzz-cut-filter": {
    title: "寸头滤镜",
    description:
      "上传成年人肖像，预览 3–5 毫米寸头或短发效果，同时保留同一个人、衣服、构图和背景。这是创意编辑，不是理发店级精确预览。",
    primaryKeyword: "寸头滤镜",
    faqs: [
      {
        question: "剪头发前能先预览寸头吗？",
        answer: "可以。上传清晰的成年人肖像，生成短发效果图。它是创意预览，不是真实剪发后的照片。",
      },
      {
        question: "可以选择长度或渐变吗？",
        answer:
          "可以在可编辑提示词中描述 3–5 毫米寸头、稍长的圆寸、渐变或纹理短发。模型会理解方向，但不会精确到毫米。",
      },
      {
        question: "会保留我的五官、衣服和背景吗？",
        answer:
          "默认指令会保留同一个人、表情、姿势、衣服、构图和背景。发际线、头型和阴影仍可能变化，请检查结果。",
      },
      {
        question: "长发或卷发能用吗？",
        answer:
          "可以尝试，但长发或卷发更难。结果可能留下斑块、发茬或不同的发际线。作为真实剪发参考前请先检查。",
      },
      {
        question: "生成需要登录或余额吗？",
        answer:
          "需要。上传预览只在本地完成，生成编辑图需要登录并使用账户余额。请只使用自己拥有或获准编辑的照片。",
      },
      {
        question: "可以上传别人的照片吗？",
        answer:
          "必须获得对方许可。不要上传公众人物、明星或儿童照片。如果照片未通过 likeness 审核，provider 可能会拒绝。",
      },
    ],
    seo: {
      title: "寸头滤镜 – 预览自己剪寸头的样子 | Berryon",
      description:
        "上传成年人肖像，预览 3–5 毫米寸头或短发效果，保留同一个人和场景。可编辑提示词、真实示例，生成需要登录和余额。",
    },
  },
  "ai-background-remover": {
    title: "AI 抠图：头发、毛发、玻璃的透明 PNG",
    description: `上传一张不超过 20 MB 的 JPG、PNG 或 WebP。放大检查头发、毛发和玻璃，再在 Berryon 画布里接着修。运行需要登录，每张 ${PRICES.removeBackground}。`,
    primaryKeyword: "AI 抠图",
    faqs: [
      {
        question: "AI 抠图支持哪些文件？",
        answer: "一张不超过 20 MB 的 JPG、PNG 或 WebP。请使用自己拥有或获准编辑的图片。",
      },
      {
        question: "抠图需要登录或余额吗？",
        answer: `需要。选择文件只在本地预览，真正运行需要登录并使用账户余额，每张 ${PRICES.removeBackground}。`,
      },
      {
        question: "结果是透明背景吗？",
        answer: "是。你会得到透明抠图。发布前在棋盘格和深色底上都看一眼。",
      },
      {
        question: "头发和毛发能保住吗？",
        answer:
          "细发和毛发是要检查的边缘。本页的萨摩耶和卷发是这个模型的真实抠图。放大看光晕，掉了的发丝在画布里补。",
      },
      {
        question: "玻璃和透明物体能抠干净吗？",
        answer:
          "透明玻璃、冰块和玻璃吸管比实心物体难。把那杯拿铁放到深色底上看。杯口可能变细，需要的话在画布里修。",
      },
      {
        question: "哪些边缘最难？",
        answer: "头发、毛发、玻璃、细叶、细辐条和低对比边缘。导出前放大看这些地方。",
      },
      {
        question: "抠完之后做什么？",
        answer: "把同一张抠图带进 Berryon 画布。掉了的边补上，再导出。",
      },
    ],
    seo: {
      title: "AI 抠图 / 背景移除 – 头发、毛发、玻璃的透明 PNG | Berryon",
      description: `在线 AI 抠图与去背景工具：精准处理发丝、宠物毛发与透明玻璃边缘并输出透明 PNG，支持放大核对边缘并在 Berryon 画布继续精修，运行需要登录，每张 ${PRICES.removeBackground}。`,
    },
  },
  "ai-image-upscaler": {
    title: "图片高清修复：AI 图片放大与 AI 图片放大器",
    description: `上传一张照片，做一次图片高清修复。这个 AI 图片放大器会推断边缘和纹理，输出 2 倍的 AI 放大图，和单纯拉大像素不同。100 万像素的照片放大 2 倍是 ${PRICES.upscaleOneMegapixel}，大图会更高。`,
    primaryKeyword: "AI 图片放大器",
    faqs: [
      {
        question: "图片高清修复和照片高清修复一样吗？",
        answer: `一样。上传一张照片就能做照片高清修复，也就是这一页的高清修复：Berryon 会推断边缘和纹理，做成 2 倍图，和浏览器缩放不同。应用里的名称是图片高清修复。100 万像素的照片放大 2 倍是 ${PRICES.upscaleOneMegapixel}，大图会更高。完成后核对人脸、产品标签、小字和重复纹理。`,
      },
      {
        question: "这里的 AI 图片放大会做什么？",
        answer:
          "上传一张照片。Berryon 会做成 2 倍图，并推断边缘和纹理。这一页就是 AI 图片放大器，应用里的名称是图片高清修复。",
      },
      {
        question: "AI 图片放大器只是把图拉大吗？",
        answer: `不是。浏览器缩放只改像素尺寸，而且留在本机。这个 AI 图片放大器需要登录。按输出每百万像素 ${PRICES.upscalePerMegapixel} 计价，所以 100 万像素的照片放大 2 倍是 ${PRICES.upscaleOneMegapixel}，大图会更高。`,
      },
      {
        question: "放大后要检查什么？",
        answer: "人脸、标签、小字和重复纹理。模型可能会补上原图里没有的细节。",
      },
    ],
    seo: {
      title: "图片高清修复 | AI 图片放大 | AI 图片放大器 | Berryon",
      description: `图片高清修复：上传照片做 AI 图片放大。这个 AI 图片放大器会推断边缘和纹理，做成 2 倍图，不是浏览器拉大。100 万像素的照片放大 2 倍是 ${PRICES.upscaleOneMegapixel}，大图会更高。`,
    },
  },
  "ai-watermark-remover": {
    title: "校样章、角落标识与 PREVIEW 平铺",
    description:
      "用在你拥有或可以编辑的球鞋商品图、旅行照片和桌面渲染上。Berryon 只重建被挡住的像素，商品标签、签名和版权行会留下来。",
    primaryKeyword: "AI 去水印",
    faqs: [
      {
        question: "可以去掉哪些标记？",
        answer: "你拥有或有权编辑的图片上的校样章、角落标识、时间戳，以及平铺的 PREVIEW 字样。",
      },
      {
        question: "可以去掉图库或创作者水印吗？",
        answer:
          "不可以。Berryon 不应用于去掉第三方图片上的权利声明、图库水印、创作者签名或版权标记。",
      },
    ],
    seo: {
      title: "AI 去水印：校样章、角落标识与 PREVIEW 平铺 | Berryon",
      description:
        "在你有权编辑的球鞋商品图、旅行照片和桌面渲染上，去掉校样章、角落标识和 PREVIEW 平铺。只重建被挡住的像素，真实标签会留下来。",
    },
  },
  "ai-logo-generator": {
    title: "AI Logo 生成器",
    description: `方形标志在 GPT Image 2.6 Flare 上是 ${PRICES.logo}，在 Nano Banana 2.1 上是 ${PRICES.logoAlt}。雕塑感字母、趣味字标、让人记住的符号，再把图片带进画布继续改。`,
    primaryKeyword: "AI Logo 生成器",
    faqs: [
      {
        question: "这个 AI Logo 生成器要多少钱？",
        answer: `默认的方形标志在 GPT Image 2.6 Flare 上是 ${PRICES.logo}，换成 Nano Banana 2.1 是 ${PRICES.logoAlt}。新账户注册时有 ${MARKETING_BILLING.signupBalance} 余额。`,
      },
      {
        question: "我可以在这个页面直接生成 logo 吗？",
        answer: "可以。从八个方向里选一个，写下品牌名和几句说明，登录后生成一版概念。",
      },
      {
        question: "生成的 logo 可以直接商用吗？",
        answer: "不建议直接当最终商标。请检查原创性，重建矢量稿，并在发布前做商标审查。",
      },
    ],
    seo: {
      title: "AI Logo 生成器 | Berryon",
      description: `AI Logo 生成器：方形标志在 GPT Image 2.6 Flare 上是 ${PRICES.logo}，在 Nano Banana 2.1 上是 ${PRICES.logoAlt}。`,
    },
  },
  "ai-character-sheet-generator": {
    title: "AI 角色设定表与转面生成器",
    description: "上传一张角色图，得到转面参考表：正面、四分之三侧面、侧面、背面、表情和配色。",
    primaryKeyword: "AI 角色设定表生成器",
    faqs: [
      {
        question: "可以用 AI 做角色转面吗？",
        answer:
          "可以。上传一张角色图，Berryon 会把正面、四分之三侧面、侧面和背面放在同一张图里，并带上表情特写和配色。复用前请核对脸、服装和比例。",
      },
      {
        question: "能从已有图片做角色设定参考表吗？",
        answer:
          "可以。结果是这名角色的一张视觉参考，各视图保持同一身份、服装和配色。交给动画或 3D 之前，先看视图是否对齐。",
      },
      {
        question: "Berryon 的 AI 角色设定表生成器怎么用？",
        answer: `上传一张你拥有或可以使用的清晰角色图，登录后生成。多视图方向已经设好，不用写提示词。一张 ${PRICES.characterSheet}。新账户注册时有 ${MARKETING_BILLING.signupBalance} 余额。`,
      },
      {
        question: "怎样让各视图里的角色保持一致？",
        answer:
          "用能看清脸、发型、服装、配饰和配色的图。生成后逐格对比。手、衣缝和比例仍可能在视图之间发生变化。",
      },
    ],
    seo: {
      title: "AI 角色设定表生成器：转面与参考表 | Berryon",
      description: `上传角色图，得到多角度转面和设定参考表：正面、侧面、背面、表情与配色。一张 ${PRICES.characterSheet}。`,
    },
  },
  "ai-product-photography": {
    title: "一张商品原图生成 AI 商业摄影",
    description:
      "上传一张手机随手拍的商品图，生成干净的电商白底棚拍图或自然光场景大片，严格保持包装文字、瓶身比例与材质细节。支持直接进入 Berryon 无限画布制作完整详情页。",
    primaryKeyword: "AI 商品摄影",
    faqs: [
      {
        question: "AI 商品摄影能保住包装上的品牌字样和数字吗？",
        answer:
          "默认棚拍指令会明确要求锁住商品外形、配色和正面标签文字，仅替换台面、光线与背景。发布店铺前，仍建议放大检查小号配料表与规格数字。",
      },
      {
        question: "同一张原图可以既出白底图又出生活场景图吗？",
        answer:
          "可以。保留默认指令即可出干净棚拍图，修改提示词中的台面材质和光影（如洞石、木桌、晨光窗影）即可出场景图，还能进画布统一排版。",
      },
      {
        question: "什么样的原图效果最好？",
        answer: "光线均匀、正面包装字样清晰可读、没有手部或杂物遮挡商品边缘的手机实拍图效果最稳。",
      },
      {
        question: "需要登录或余额吗？",
        answer: `上传原图本地预览免费；运行 AI 商拍需要登录并使用账户余额，新账户注册时有 ${MARKETING_BILLING.signupBalance} 余额，提交前会显示价格。`,
      },
    ],
    seo: {
      title: "AI 商品摄影：一张商品图生成电商白底与场景大片 | Berryon",
      description:
        "上传一张手机商品实拍图，生成保留包装文字与外形的电商棚拍白底图和场景主图，支持在 Berryon 画布继续制作详情页。",
    },
  },
  "photo-restoration": {
    title: "AI 老照片修复：去折痕、去划痕与清晰还原",
    description:
      "上传扫描或手机平拍的旧家庭照片，自动清理折痕、划痕、灰尘、泛黄偏色与模糊，同时尽量保留原本人物五官、神态与年代感。修复后可一键衔接「老照片动起来」。",
    primaryKeyword: "AI 老照片修复",
    faqs: [
      {
        question: "AI 老照片修复可以修哪些破损？",
        answer:
          "支持修复纸面折痕、白色划痕、灰尘斑点、发黄或偏红褪色以及轻微失焦模糊，同时保持原有构图和人物。",
      },
      {
        question: "修复时会把家人的长相改掉吗？",
        answer:
          "默认指令禁止过度磨皮和换脸美化；但如果照片人脸关键部位有大面积物理缺失，模型仍会基于周边纹理推算，请对照原图确认。",
      },
      {
        question: "修复完可以让老照片动起来吗？",
        answer:
          "可以。先在这里清理折痕与模糊，再下载成图传到 Berryon 的「老照片动起来」（/animate-old-photos），即可生成 4 秒自然动态短片。",
      },
      {
        question: "需要登录或余额吗？",
        answer: "本地预览免费；AI 修复需要登录并使用账户余额，生成前会显示价格。",
      },
    ],
    seo: {
      title: "AI 老照片修复：在线去折痕、去划痕、还原清晰色彩 | Berryon",
      description:
        "在线 AI 老照片修复工具：修复折痕、划痕、褪色与模糊的家庭老照片，保留真实五官与自然胶片质感，修复后可一键生成动态纪念视频。",
    },
  },
};
