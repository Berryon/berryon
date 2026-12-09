import type { MarketingLocale } from "../../lib/i18n";
import type { BrowserImageToolId } from "../browser-image-tools";

export const utilityDiscoveryCopy: Record<
  MarketingLocale,
  Record<BrowserImageToolId, readonly [string, string]>
> = {
  en: {
    "batch-image-cropper": ["Batch image cropper", "Crop a group of images to one aspect ratio."],
    "image-converter": ["Image converter", "Convert images between PNG, JPG, and WebP."],
    "webp-to-png": ["WebP to PNG", "Convert WebP images to PNG while keeping transparency."],
    "webp-to-jpg": ["WebP to JPG", "Convert WebP images to JPG; transparent areas become white."],
    "png-to-webp": ["PNG to WebP", "Create lighter WebP versions of PNG images."],
    "jpg-to-png": ["JPG to PNG", "Convert JPG images to PNG for compatible tools and forms."],
    "image-resizer": ["Image resizer", "Resize images by width, height, or scale."],
    "image-compressor": [
      "Image compressor",
      "Reduce JPG or WebP file size while adjusting quality.",
    ],
    "remove-exif-metadata": [
      "Remove EXIF metadata",
      "Export clean image copies without embedded metadata.",
    ],
    "favicon-generator": [
      "Favicon generator",
      "Create common favicon and app icon PNG sizes from one image.",
    ],
    "rotate-image": [
      "Rotate or flip image",
      "Rotate or flip images and download the transformed copies.",
    ],
    "image-color-picker": [
      "Image color picker",
      "Extract a color palette and download its HEX values.",
    ],
    "split-image": ["Split image", "Cut an image into slices by height or into rows and columns."],
    "sprite-sheet-maker": [
      "Sprite sheet maker",
      "Pack PNG, JPG, or WebP frames into a free local PNG atlas and JSON.",
    ],
  },
  "zh-CN": {
    "batch-image-cropper": ["批量图片裁切", "将多张图片裁成相同的宽高比。"],
    "image-converter": ["图片格式转换", "在 PNG、JPG 和 WebP 之间转换图片。"],
    "webp-to-png": ["WebP 转 PNG", "将 WebP 转为 PNG，并保留透明区域。"],
    "webp-to-jpg": ["WebP 转 JPG", "将 WebP 转为 JPG，透明区域会变为白色。"],
    "png-to-webp": ["PNG 转 WebP", "将 PNG 图片转换为体积更小的 WebP。"],
    "jpg-to-png": ["JPG 转 PNG", "将 JPG 图片转为兼容更多工具和表单的 PNG。"],
    "image-resizer": ["图片尺寸调整", "按宽度、高度或比例缩放图片。"],
    "image-compressor": ["图片压缩", "调整画质以缩小 JPG 或 WebP 文件体积。"],
    "remove-exif-metadata": ["移除 EXIF 信息", "导出不含嵌入元数据的图片副本。"],
    "favicon-generator": ["网站图标生成器", "从一张图片生成常用尺寸的 PNG 网站和应用图标。"],
    "rotate-image": ["旋转或翻转图片", "旋转或翻转图片，并下载处理后的副本。"],
    "image-color-picker": ["图片取色", "提取图片配色，并下载对应的 HEX 色值。"],
    "split-image": ["图片切片", "按高度切分图片，或将其分成行和列。"],
    "sprite-sheet-maker": [
      "精灵图制作器",
      "在浏览器里免费把 PNG、JPG 或 WebP 帧打包成 PNG 图集，并导出 JSON 坐标。",
    ],
  },
  ja: {
    "batch-image-cropper": ["画像を一括トリミング", "複数の画像を同じ縦横比に切り抜きます。"],
    "image-converter": ["画像形式を変換", "PNG、JPG、WebP の間で画像形式を変換します。"],
    "webp-to-png": ["WebP から PNG", "透明部分を保ったまま WebP を PNG に変換します。"],
    "webp-to-jpg": ["WebP から JPG", "WebP を JPG に変換し、透明部分は白にします。"],
    "png-to-webp": ["PNG から WebP", "PNG 画像をより軽い WebP に変換します。"],
    "jpg-to-png": ["JPG から PNG", "JPG を各種ツールやフォームで使える PNG に変換します。"],
    "image-resizer": ["画像サイズを変更", "幅、高さ、または倍率を指定して画像を縮小・拡大します。"],
    "image-compressor": [
      "画像を圧縮",
      "画質を調整して JPG / WebP のファイルサイズを小さくします。",
    ],
    "remove-exif-metadata": ["EXIF 情報を削除", "埋め込みメタデータを含まない画像を出力します。"],
    "favicon-generator": [
      "ファビコンを作成",
      "1枚の画像から一般的なサイズの PNG アイコンを作成します。",
    ],
    "rotate-image": ["画像を回転・反転", "画像を回転または反転して、加工後の画像を保存します。"],
    "image-color-picker": [
      "画像から色を抽出",
      "画像のカラーパレットを抽出し、HEX 値を保存します。",
    ],
    "split-image": ["画像を分割", "高さを指定して切り分けるか、行と列に分割します。"],
    "sprite-sheet-maker": [
      "スプライトシートを作成",
      "ブラウザ内で無料。PNG・JPG・WebP のフレームを PNG アトラスと JSON 座標にまとめます。",
    ],
  },
  ko: {
    "batch-image-cropper": ["이미지 일괄 자르기", "여러 이미지를 같은 가로세로 비율로 자릅니다."],
    "image-converter": ["이미지 형식 변환", "PNG, JPG, WebP 사이에서 이미지 형식을 변환합니다."],
    "webp-to-png": ["WebP를 PNG로", "투명도를 유지하면서 WebP 이미지를 PNG로 변환합니다."],
    "webp-to-jpg": ["WebP를 JPG로", "WebP를 JPG로 변환하며 투명한 부분은 흰색이 됩니다."],
    "png-to-webp": ["PNG를 WebP로", "PNG 이미지를 더 가벼운 WebP로 변환합니다."],
    "jpg-to-png": ["JPG를 PNG로", "JPG 이미지를 여러 도구와 양식에서 쓸 수 있는 PNG로 변환합니다."],
    "image-resizer": [
      "이미지 크기 조절",
      "너비, 높이 또는 비율을 지정해 이미지 크기를 조절합니다.",
    ],
    "image-compressor": ["이미지 압축", "품질을 조절해 JPG 또는 WebP 파일 크기를 줄입니다."],
    "remove-exif-metadata": [
      "EXIF 정보 제거",
      "포함된 메타데이터가 없는 이미지 사본을 내보냅니다.",
    ],
    "favicon-generator": [
      "파비콘 만들기",
      "이미지 하나로 자주 쓰이는 크기의 PNG 아이콘을 만듭니다.",
    ],
    "rotate-image": [
      "이미지 회전 및 뒤집기",
      "이미지를 회전하거나 뒤집어 처리된 사본을 저장합니다.",
    ],
    "image-color-picker": [
      "이미지 색상 추출",
      "이미지에서 색상 팔레트를 추출하고 HEX 값을 저장합니다.",
    ],
    "split-image": ["이미지 분할", "높이를 기준으로 자르거나 행과 열로 나눕니다."],
    "sprite-sheet-maker": [
      "스프라이트 시트 만들기",
      "브라우저에서 무료로 PNG, JPG, WebP 프레임을 PNG 아틀라스와 JSON 좌표로 묶습니다.",
    ],
  },
};

export const localToolDirectoryCopy: Record<
  MarketingLocale,
  { title: string; body: string; all: string }
> = {
  en: {
    title: "More free tools",
    body: "Crop, convert, compress, or make posters, all in your browser.",
    all: "View all tools",
  },
  "zh-CN": {
    title: "更多免费工具",
    body: "裁切、转换、压缩或制作海报，都在浏览器中完成。",
    all: "查看全部工具",
  },
  ja: {
    title: "無料ツールをもっと見る",
    body: "トリミング、変換、圧縮、ポスター作成をすべてブラウザで行えます。",
    all: "すべてのツールを見る",
  },
  ko: {
    title: "더 많은 무료 도구",
    body: "자르기, 변환, 압축, 포스터 제작을 모두 브라우저에서 할 수 있습니다.",
    all: "모든 도구 보기",
  },
};
