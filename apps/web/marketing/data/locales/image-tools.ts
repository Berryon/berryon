import type { MarketingLocale } from "../../lib/i18n";
import { jaImageToolsCopy } from "./image-tools.ja";
import { koImageToolsCopy } from "./image-tools.ko";

export const imageToolsCopy = {
  en: {
    errors: {
      invalidFile: "Please upload an image file.",
      readFailed: "Could not read this image. Try another file.",
      missingImage: "Upload an image first.",
      processingFailed: "Processing failed. Try a smaller image or another format.",
      missingOutput: "Generate output files first.",
    },
    upload: {
      title: "Drop an image here",
      body: "PNG, JPG, WebP, or any image your browser can read. Files stay local.",
      selected: "selected",
    },
    mode: {
      slice: "Long image slicing",
      convert: "Format conversion",
      sliceShort: "Slice",
      convertShort: "Convert",
    },
    controls: {
      partHeight: "Part height",
      pixels: "px",
      outputFormat: "Output format",
      formatHint:
        "Choose PNG for lossless output, JPG for smaller files, or WebP for web delivery.",
      outputHint: "Output will use",
      process: "Process image",
      processing: "Processing...",
      reset: "Reset",
      downloadAll: "Download all",
    },
    slice: {
      hint: "Use presets for common social formats, or enter an exact slice height.",
      convertHint:
        "Format conversion keeps the original dimensions and changes only the output type.",
      cutPosition: "Cut position from the top (px)",
      addCut: "Add cut",
      clearCuts: "Clear all cuts",
      removeCut: "Remove cut",
      parts: "parts",
      cuts: "manual cuts",
      preview: "Preview shows where the image will be split.",
    },
    preview: {
      empty: "Upload an image to preview slicing or conversion locally.",
      convertAlt: "Uploaded source preview",
      freeCropAlt: "Free crop preview",
    },
    output: {
      title: "Output",
      generated: "file(s) generated",
      emptyTitle: "No output yet",
      emptyBody: "Process an image to create downloadable files.",
      download: "Download",
    },
  },
  "zh-CN": {
    errors: {
      invalidFile: "请上传图片文件。",
      readFailed: "无法读取这张图片，请换一个文件试试。",
      missingImage: "请先上传一张图片。",
      processingFailed: "处理失败。请尝试更小的图片或其他格式。",
      missingOutput: "请先生成输出文件。",
    },
    upload: {
      title: "把图片拖到这里",
      body: "支持 PNG、JPG、WebP 或浏览器可读取的图片。文件会留在本地。",
      selected: "已选择",
    },
    mode: {
      slice: "长图切片",
      convert: "格式转换",
      sliceShort: "切片",
      convertShort: "转换",
    },
    controls: {
      partHeight: "分片高度",
      pixels: "像素",
      outputFormat: "输出格式",
      formatHint: "PNG 适合无损输出，JPG 文件更小，WebP 适合网页投放。",
      outputHint: "输出将使用",
      process: "处理图片",
      processing: "处理中...",
      reset: "重置",
      downloadAll: "下载全部",
    },
    slice: {
      hint: "使用常见社媒比例预设，或输入精确的分片高度。",
      convertHint: "格式转换会保留原始尺寸，只改变输出类型。",
      cutPosition: "切线距顶部的位置（像素）",
      addCut: "添加切线",
      clearCuts: "清除所有切线",
      removeCut: "移除切线",
      parts: "段",
      cuts: "条手动切线",
      preview: "预览会显示图片将在哪里被切开。",
    },
    preview: {
      empty: "上传图片后即可在本地预览切片或格式转换。",
      convertAlt: "上传源图预览",
      freeCropAlt: "自由裁切预览",
    },
    output: {
      title: "输出",
      generated: "个文件已生成",
      emptyTitle: "暂无输出",
      emptyBody: "处理图片后会生成可下载文件。",
      download: "下载",
    },
  },
  ja: jaImageToolsCopy,
  ko: koImageToolsCopy,
} as const satisfies Record<MarketingLocale, unknown>;

export type ImageToolsCopy = (typeof imageToolsCopy)[MarketingLocale];
