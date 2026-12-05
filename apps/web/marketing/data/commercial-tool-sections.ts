import type { MarketingLocale } from "../lib/i18n";
import type { ToolPageStandardSections } from "./tool-page-standard-sections";

const productPhotographyEn: ToolPageStandardSections = {
  useCases: [
    {
      title: "Marketplace white-background listings",
      body: "Turn a raw factory sample or kitchen-table phone shot into a clean studio image ready for Shopify, Amazon, or wholesale line sheets.",
    },
    {
      title: "Editorial & seasonal lifestyle sets",
      body: "Restage the exact same bottle, mug, or box on travertine stone, morning linen, or sunlit plaster without booking a studio shoot.",
    },
    {
      title: "Canvas PDP & ad campaign boards",
      body: "Send your studio renders directly into the Berryon canvas to compare angles, keep brand colors locked, and place editable headline copy.",
    },
  ],
  steps: [
    {
      title: "Upload one clear product photo",
      body: "Shoot your product straight-on or at a slight three-quarter angle with the full silhouette and front label readable.",
    },
    {
      title: "Pick studio clean or edit the scene",
      body: "Use the default studio white/neutral instruction, or edit the prompt to specify surface material, shadow direction, and mood.",
    },
    {
      title: "Inspect label fidelity & open on canvas",
      body: "Zoom in on typography, logo marks, and product edges, then download or continue in the Berryon canvas for multi-shot listings.",
    },
  ],
  limits: [
    {
      title: "Inspect fine print before publishing",
      body: "Large brand names stay crisp, while very small ingredient lists or barcodes can blur or shift slightly—always verify before going live.",
    },
    {
      title: "Keep the label unobstructed in the source",
      body: "If fingers, glare, or heavy shadows hide parts of the packaging in your upload, the model cannot guess missing text accurately.",
    },
    {
      title: "Owned or licensed products only",
      body: "Upload photographs of products you own or are authorized to market; do not generate deceptive claims or third-party trademarks.",
    },
  ],
};

const productPhotographyZh: ToolPageStandardSections = {
  useCases: [
    {
      title: "电商白底/浅灰标准主图",
      body: "把工厂打样或桌边手机随手拍的商品图，直接转为干净布光的标准棚拍主图。",
    },
    {
      title: "自然光生活场景与季节大片",
      body: "基于同一张商品原图，快速拓展洞石底座、亚麻桌面或晨光窗影等多种场景，省去反复搭景。",
    },
    {
      title: "衔接画布做整套详情页与广告板",
      body: "将生成的商拍图送入 Berryon 无限画布，横向对比多角度成图并直接叠加可编辑卖点文案。",
    },
  ],
  steps: [
    {
      title: "上传一张清晰的商品原图",
      body: "正拍或微侧拍，确保商品完整轮廓与正面包装标签清晰可见、不被遮挡。",
    },
    {
      title: "套用默认棚拍或微调布景提示词",
      body: "直接使用默认的商业影棚指令，或修改文字指定白底、洞石、木桌、暖光等具体布景。",
    },
    {
      title: "放大核对文字，并进画布精修",
      body: "确认品牌名、容量数字和瓶身比例准确后，下载成品或继续在画布中延展整套详情页素材。",
    },
  ],
  limits: [
    {
      title: "极小号配料表需人工复核",
      body: "主品牌字样通常清晰稳定，但极小号成分表或条形码仍可能轻微变形，上架前请放大检查。",
    },
    {
      title: "原图避免强反光与遮挡",
      body: "如果原图里手部遮挡标签或闪光灯过曝，模型无法凭空还原被挡住的文字。",
    },
    {
      title: "仅限自有或授权商品",
      body: "请仅上传你拥有或获准推广的商品照片，不要伪造第三方品牌标识或误导性宣传。",
    },
  ],
};

const photoRestorationEn: ToolPageStandardSections = {
  useCases: [
    {
      title: "Save folded & scratched family prints",
      body: "Remove heavy paper creases, dust specks, and age spots from album prints passed down across generations.",
    },
    {
      title: "Correct faded sepia & 1980s color shifts",
      body: "Recover balanced tonal contrast and natural skin tones from yellowed, washed-out, or magenta-shifted prints.",
    },
    {
      title: "Prepare old photos before animating",
      body: "Clean surface scratches and softness first, then bring the restored portrait into Berryon's Animate Old Photos page for a 4-second keepsake clip.",
    },
  ],
  steps: [
    {
      title: "Upload a scan or flat phone photo",
      body: "Scan at 300–600 DPI or photograph the print flat near soft daylight with no flash glare.",
    },
    {
      title: "Keep the default restoration instruction",
      body: "The built-in instruction targets physical wear, blur, and fade while locking faces and period clothing—edit it if you want to keep black-and-white tones.",
    },
    {
      title: "Inspect faces, download, or animate",
      body: "Compare eyes, mouth, and clothing against your original scan, then download or send the restored image to Animate Old Photos.",
    },
  ],
  limits: [
    {
      title: "Missing facial regions are estimated",
      body: "Surface creases and scratches clean up cleanly, but if a tear physically erased an eye or face, the reconstruction is an approximation.",
    },
    {
      title: "Avoid glossy flash glare in phone captures",
      body: "White reflections from overhead bulbs can hide detail underneath; shoot angled near window light if you do not have a scanner.",
    },
    {
      title: "Private family photos with permission",
      body: "Upload only photographs you own or have permission to restore.",
    },
  ],
};

const photoRestorationZh: ToolPageStandardSections = {
  useCases: [
    {
      title: "修复折痕、划痕与斑点老照片",
      body: "清理家庭相册中多年保存留下的折痕、白点划痕、霉斑与灰尘噪点。",
    },
    {
      title: "矫正发黄褪色与 80/90 年代偏色",
      body: "还原发黄发灰或泛洋红的老彩照色彩，同时保留自然胶片质感，不变成过度磨皮的假脸。",
    },
    {
      title: "修复后直接衔接「老照片动起来」",
      body: "先修复清晰度和表面破损，再将成图送到 Berryon「老照片动起来」生成 4 秒眨眼微笑纪念短视频。",
    },
  ],
  steps: [
    {
      title: "上传扫描件或平拍清晰旧照",
      body: "优先使用扫描仪扫描；用手机翻拍时尽量在柔和自然光下垂直平拍，避开闪光灯反光。",
    },
    {
      title: "直接运行修复或微调色调要求",
      body: "默认指令会自动修补折痕、划痕、模糊与偏色并锁定五官；如需保持黑白原貌可在提示词中注明。",
    },
    {
      title: "对照原图检查五官，下载或生成动态视频",
      body: "重点对比眼睛、嘴部与衣物细节，确认无误后下载保存，或前往「老照片动起来」制作纪念短片。",
    },
  ],
  limits: [
    {
      title: "大面积缺失区域属于模型推算",
      body: "折痕和细小划痕修复效果最好；如果人脸关键部位已物理撕毁缺失，补全结果仅供参考。",
    },
    {
      title: "尽量避免翻拍反光",
      body: "相纸表面的强光反光会遮盖原有细节，影响还原准确度。",
    },
    {
      title: "仅限本人拥有或获准修复的照片",
      body: "请仅上传你拥有版权或经家人同意修复的照片。",
    },
  ],
};

export function getProductPhotographySections(locale: MarketingLocale): ToolPageStandardSections {
  return locale === "zh-CN" ? productPhotographyZh : productPhotographyEn;
}

export function getPhotoRestorationSections(locale: MarketingLocale): ToolPageStandardSections {
  return locale === "zh-CN" ? photoRestorationZh : photoRestorationEn;
}
