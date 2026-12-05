import type { MarketingLocale } from "../lib/i18n";
import type { ToolPageStandardSections } from "./tool-page-standard-sections";

const baldEn: ToolPageStandardSections = {
  useCases: [
    {
      title: "Preview a bald look",
      body: "See how a shaved head changes your face, styling, and first impression before you commit to the clippers.",
    },
    {
      title: "Compare hair directions",
      body: "Put a bald edit next to your current portrait and a short-hair option without booking a new photoshoot.",
    },
    {
      title: "Plan a character or costume",
      body: "Preview a bald character for a short film, costume test, avatar, or storyboard before production.",
    },
  ],
  steps: [
    {
      title: "Upload a clear adult portrait",
      body: "Use a front-facing photo with even light, visible hair, and a neutral expression. You must own the photo or have permission to edit it.",
    },
    {
      title: "Describe the change",
      body: "Keep the default bald instruction or adjust it: smooth bald head, very short stubble, or a specific look. The prompt stays editable.",
    },
    {
      title: "Generate and inspect",
      body: "Sign in, check the credit estimate, and compare the face, head shape, hairline shadow, ears, clothing, and background in the result.",
    },
  ],
  limits: [
    {
      title: "Creative edit, not a prediction",
      body: "This is not a medical tool, a hair-loss forecast, or an identity verification. It is an illustrative image edit.",
    },
    {
      title: "Head shape and shadows can shift",
      body: "Removing hair changes the silhouette, lighting, and face proportions. Inspect the result and retry if the person stops reading as the same adult.",
    },
    {
      title: "Permission required",
      body: "Use only photos of adults you own or have permission to edit. Do not upload public figures, celebrities, or images of children.",
    },
  ],
};

const baldZh: ToolPageStandardSections = {
  useCases: [
    {
      title: "预览光头造型",
      body: "在真正剃头之前，先看光头会如何改变脸型、造型和整体印象。",
    },
    {
      title: "比较发型方向",
      body: "把光头效果和现在的照片、短发方案放在一起比较，不必重新拍一组照片。",
    },
    {
      title: "角色与造型测试",
      body: "为短片、cosplay、头像或分镜预览光头角色，再决定是否进入制作。",
    },
  ],
  steps: [
    {
      title: "上传清晰的成年人肖像",
      body: "使用正面、光线均匀、头发可见、表情自然的照片。你必须拥有照片或获得编辑许可。",
    },
    {
      title: "描述想要的变化",
      body: "保留默认的光头指令，或改成“光滑光头”“极短发茬”等具体方向。提示词可以随时修改。",
    },
    {
      title: "生成并检查",
      body: "登录、确认预计积分，再检查生成结果中的五官、头型、发际线阴影、耳朵、衣服和背景。",
    },
  ],
  limits: [
    {
      title: "创意编辑，不是预测",
      body: "这不是医疗工具、脱发预测或身份验证，只是一张示意性的图片编辑。",
    },
    {
      title: "头型和阴影会变化",
      body: "去掉头发会改变轮廓、光线和面部比例。请检查结果；如果不像同一个人，调整提示词重试。",
    },
    {
      title: "必须获得许可",
      body: "只使用你拥有或获准编辑的成年人照片。不要上传公众人物、明星或儿童照片。",
    },
  ],
};

const buzzCutEn: ToolPageStandardSections = {
  useCases: [
    {
      title: "Preview a buzz cut",
      body: "See a short, even crop before the clippers, and judge how it changes your face and styling.",
    },
    {
      title: "Compare short lengths",
      body: "Test a 3–5 mm buzz against a slightly longer crew cut, fade, or textured crop.",
    },
    {
      title: "Plan a character look",
      body: "Preview a military, sports, sci-fi, or post-apocalyptic character before a shoot or storyboard.",
    },
  ],
  steps: [
    {
      title: "Upload a clear adult portrait",
      body: "Use a front-facing photo with even light, visible hairline, and a neutral expression. You must own the photo or have permission to edit it.",
    },
    {
      title: "Describe the length",
      body: "Keep the default buzz-cut instruction or name a length, fade, or texture. The prompt stays editable.",
    },
    {
      title: "Generate and inspect",
      body: "Sign in, check the credit estimate, and compare the hairline, head shape, ears, face, clothing, and background.",
    },
  ],
  limits: [
    {
      title: "Not a barber-exact preview",
      body: "The model interprets the length and style. It does not measure millimetres or guarantee the exact clipper guard a barber would use.",
    },
    {
      title: "Hairline and texture can change",
      body: "Long or curly hair may leave patches, stubble, or a different hairline. Check the result before using it as a reference.",
    },
    {
      title: "Permission required",
      body: "Use only photos of adults you own or have permission to edit. Do not upload public figures, celebrities, or images of children.",
    },
  ],
};

const buzzCutZh: ToolPageStandardSections = {
  useCases: [
    {
      title: "预览寸头",
      body: "在推剪之前先看短寸头的效果，判断它如何改变脸型和整体造型。",
    },
    {
      title: "比较短发长度",
      body: "把 3–5 毫米寸头和稍长的圆寸、渐变、纹理短发放在一起比较。",
    },
    {
      title: "角色造型测试",
      body: "为军事、运动、科幻或废土角色预览寸头造型，再进入拍摄或分镜。",
    },
  ],
  steps: [
    {
      title: "上传清晰的成年人肖像",
      body: "使用正面、光线均匀、发际线可见、表情自然的照片。你必须拥有照片或获得编辑许可。",
    },
    {
      title: "描述长度",
      body: "保留默认的寸头指令，或写明长度、渐变和纹理。提示词可以随时修改。",
    },
    {
      title: "生成并检查",
      body: "登录、确认预计积分，再检查发际线、头型、耳朵、五官、衣服和背景。",
    },
  ],
  limits: [
    {
      title: "不是理发店级精确预览",
      body: "模型会理解长度和风格，但不会精确到毫米，也不能保证和某一把推剪限位梳完全一致。",
    },
    {
      title: "发际线和发质会变化",
      body: "长发或卷发可能留下斑块、发茬或不同的发际线。作为参考前请先检查结果。",
    },
    {
      title: "必须获得许可",
      body: "只使用你拥有或获准编辑的成年人照片。不要上传公众人物、明星或儿童照片。",
    },
  ],
};

export const baldFilterSections: Record<MarketingLocale, ToolPageStandardSections> = {
  en: baldEn,
  "zh-CN": baldZh,
  ja: baldEn,
  ko: baldEn,
};

export const buzzCutFilterSections: Record<MarketingLocale, ToolPageStandardSections> = {
  en: buzzCutEn,
  "zh-CN": buzzCutZh,
  ja: buzzCutEn,
  ko: buzzCutEn,
};

const hairColorEn: ToolPageStandardSections = {
  useCases: [
    {
      title: "Preview a shade before dyeing",
      body: "See how a cooler, warmer, lighter, or darker shade changes your face and styling before you book an appointment or buy a box dye.",
    },
    {
      title: "Compare several directions fast",
      body: "Generate one shade, then rerun with another and keep both in the same canvas project as a color board instead of guessing from swatches.",
    },
    {
      title: "Match a character or wardrobe",
      body: "Preview a hair color on a model, cosplay, avatar, or storyboard before production without a new photoshoot.",
    },
  ],
  steps: [
    {
      title: "Upload a clear adult portrait",
      body: "Use a front-facing photo with even light, visible hair, and a neutral expression. You must own the photo or have permission to edit it.",
    },
    {
      title: "Name the shade",
      body: "Keep the default ash-brown instruction or replace it with the color you want: copper, icy blonde, cherry red, or a natural brown. The prompt stays editable.",
    },
    {
      title: "Generate and inspect",
      body: "Sign in, check the credit estimate, and compare the hairline, strand highlights, eyebrow color, skin tone, and background in the result.",
    },
  ],
  limits: [
    {
      title: "Creative preview, not a dye simulation",
      body: "This is an illustrative image edit. It does not model a specific product, developer strength, or the way your hair will fade over weeks.",
    },
    {
      title: "Hairline and texture can shift",
      body: "Large shade jumps are harder: very dark hair going several shades lighter, or heavily highlighted hair going darker, may look flat or lose strand detail.",
    },
    {
      title: "Permission required",
      body: "Use only photos of adults you own or have permission to edit. Do not upload public figures, celebrities, or images of children.",
    },
  ],
};

const hairColorZh: ToolPageStandardSections = {
  useCases: [
    {
      title: "染发前先看效果",
      body: "在预约沙龙或买染发膏之前，先看冷调、暖调、更浅或更深的颜色如何改变脸型和整体造型。",
    },
    {
      title: "快速比较多个方向",
      body: "先生成一个色号，再换另一个重新生成，把结果放在同一个画布项目里做发色方案板，而不是靠色卡猜。",
    },
    {
      title: "匹配角色或造型",
      body: "在拍摄前为模特、cosplay、虚拟形象或分镜预览发色，不必重新拍一组照片。",
    },
  ],
  steps: [
    {
      title: "上传清晰的成年人肖像",
      body: "使用正面、光线均匀、头发清晰、表情自然的照片。照片必须是你自己的，或已获得编辑许可。",
    },
    {
      title: "写清目标发色",
      body: "保留默认的冷灰棕指令，或换成你想要的颜色：铜色、雾金、樱桃红或自然棕。提示词始终可编辑。",
    },
    {
      title: "生成并检查",
      body: "登录后查看预估点数，生成后重点检查发际线、发丝高光、眉毛颜色、肤色和背景。",
    },
  ],
  limits: [
    {
      title: "创意预览，不是染发模拟",
      body: "这是示意图编辑，不模拟具体染发产品、双氧浓度，也不预测几周后的褪色效果。",
    },
    {
      title: "发际线与发质可能变化",
      body: "跨度过大的改色更难：很深的头发染浅好几个色阶，或重度挑染染深，可能出现发丝细节丢失或偏平。",
    },
    {
      title: "必须获得许可",
      body: "只使用你拥有或获准编辑的成年人照片。不要上传公众人物、明星或儿童照片。",
    },
  ],
};

export const hairColorSections: Record<MarketingLocale, ToolPageStandardSections> = {
  en: hairColorEn,
  "zh-CN": hairColorZh,
  ja: hairColorEn,
  ko: hairColorEn,
};
