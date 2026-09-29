import type { BrowserImageToolPage } from "./browser-image-tools";
import { webpToJpgCopy } from "./locales/webp-to-jpg";

const webpToJpg = webpToJpgCopy.en;

export const coreBrowserImageToolPages: readonly BrowserImageToolPage[] = [
  {
    id: "batch-image-cropper",
    route: "/batch-image-cropper",
    aliases: ["/bulk-image-cropper"],
    kind: "crop",
    title: "Batch Image Cropper",
    shortTitle: "Batch cropper",
    eyebrow: "BULK CROP",
    description:
      "Crop multiple images in your browser with the same aspect ratio, output format, and download-ready naming.",
    seo: {
      title: "Batch Image Cropper | Crop Multiple Images Locally",
      description:
        "Batch crop image files online without uploading them. Bulk crop photos locally to 1:1, 4:5, 16:9, or 9:16, or preserve each image's original ratio.",
    },
    inputHint: "Upload one or more PNG, JPG, or WebP images. Each file stays on this device.",
    primaryAction: "Crop images",
    preferredOutputFormat: "image/png",
    examples: [
      {
        title: "Marketplace square crops",
        body: "Give product photos one 1:1 ratio while keeping the available pixels from each source.",
      },
      {
        title: "Portrait social posts",
        body: "Crop mixed product photos to 4:5, then review each frame before downloading its PNG.",
      },
    ],
    faqs: [
      {
        question: "Does this batch cropper upload my images?",
        answer: "No. Cropping runs in the browser with local canvas APIs.",
      },
      {
        question: "Can I crop multiple images at once?",
        answer:
          "Yes. Select multiple image files and Berryon applies the same crop settings to each one.",
      },
      {
        question: "How do I batch crop images online?",
        answer:
          "Choose multiple images, set one aspect ratio, crop position, and output format, then click Crop images. Review the outputs and download each file or use Download all to start separate browser downloads. Everything runs locally in your browser.",
      },
      {
        question: "Can every photo use the same aspect ratio?",
        answer:
          "Yes. Choose 1:1, 4:5, 16:9, or 9:16 for the batch. Original keeps each source image's own ratio. Each output keeps the available pixels from its crop, so pixel dimensions may differ.",
      },
      {
        question: "Which pages should I use after batch cropping?",
        answer:
          "Use the image compressor to shrink finished crops, the image resizer for exact pixel rules, or split image when a tall creative needs ordered slices.",
      },
      {
        question: "What is the difference between batch cropping and batch resizing?",
        answer:
          "Cropping removes pixels around the edges to reach a new aspect ratio. Resizing changes pixel dimensions. Use this bulk image cropper first when composition matters, then use the image resizer if every output must also be an exact width and height.",
      },
      {
        question: "Can I batch crop landscape and portrait images together?",
        answer:
          "Yes. The same target ratio and crop position are applied to every selected image, even when the source orientations differ. Review the output previews because one center, top, bottom, left, or right anchor may frame each subject differently.",
      },
      {
        question: "Does the batch image cropper force every output to the same pixel size?",
        answer:
          "No. It gives every output the same aspect ratio while retaining the cropped region's available pixels. If a marketplace or CMS requires exact dimensions, download the crops and run them through Berryon's image resizer.",
      },
      {
        question: "Which output formats can I use for bulk image cropping?",
        answer:
          "You can export the cropped images as PNG, JPG, or WebP. The tool accepts PNG, JPG, WebP, and other image formats that your browser can read.",
      },
      {
        question: "Will Download all create a ZIP file?",
        answer:
          "No. Download all starts a browser download for each cropped image, using the original base name with a cropped suffix. Your browser may ask for permission before allowing multiple downloads.",
      },
      {
        question: "Why can a very large batch fail?",
        answer:
          "The crop work happens in browser memory, so the practical limit depends on the number, dimensions, and file size of the selected images and on your device. If processing fails, use fewer files or smaller source images per batch.",
      },
    ],
    proofs: [
      {
        id: "square-batch",
        src: "/batch-image-cropper/square-batch-proof.webp",
        width: 1536,
        height: 1024,
        alt: "Three original product photos of sneakers, a camera, and headphones above their center-cropped square PNG outputs",
        title: "Three originals, one square ratio",
        sourceLabel: "3 original photos",
        outputLabel: "3 center-cropped PNGs · 1:1",
        caption:
          "The 1200 × 1800 sneakers and 1200 × 1500 camera become 1200 × 1200 PNGs; the 1200 × 778 headphones become 778 × 778. All are square, but their pixel sizes differ.",
      },
      {
        id: "portrait-batch",
        src: "/batch-image-cropper/portrait-batch-proof.webp",
        width: 1536,
        height: 1024,
        alt: "Three original product photos of sneakers, a camera, and headphones above their center-cropped 4:5 portrait PNG outputs",
        title: "The same batch at 4:5",
        sourceLabel: "3 original photos",
        outputLabel: "3 center-cropped PNGs · 4:5",
        caption:
          "The sneakers and camera export at 1200 × 1500; the headphones export at 622 × 778. Review each center crop before downloading the separate PNG files.",
      },
    ],
    ui: {
      ...webpToJpg.ui,
      proofEyebrow: "BATCH CROP PROOF",
      proofTitle: "Three originals, one ratio per batch",
      proofNote:
        "These comparison layouts pair three original photos with PNG files downloaded from this browser cropper using center positioning. The images were arranged for comparison. Cropping runs on your device without signup, upload, or credits; Download all starts separate file downloads, not a ZIP.",
    },
    related: ["image-resizer", "image-compressor", "split-image"],
  },
  {
    id: "image-converter",
    route: "/image-converter",
    kind: "convert",
    title: "Image Converter",
    shortTitle: "Converter",
    eyebrow: "FORMAT CONVERSION",
    description:
      "Convert images between PNG, JPG, and WebP locally before downloading or continuing in Berryon canvas.",
    seo: {
      title: "Free Image Converter | Convert PNG, JPG, and WebP Locally",
      description:
        "Convert PNG, JPG, and WebP images in your browser. No upload, no signup, no credits.",
    },
    inputHint: "Upload one or more browser-readable images and choose the output format.",
    primaryAction: "Convert images",
    preferredOutputFormat: "image/webp",
    examples: [
      {
        title: "Web-ready exports",
        body: "Convert heavy PNGs into WebP files for faster pages.",
      },
      {
        title: "Compatibility copies",
        body: "Create JPG versions when a platform does not accept transparent PNG or WebP.",
      },
    ],
    faqs: [
      {
        question: "Which formats can Berryon convert?",
        answer:
          "The browser tool exports PNG, JPG, and WebP. It can read the image formats your browser supports.",
      },
      {
        question: "Do conversions cost credits?",
        answer: "No. This is a pure front-end utility and does not use AI generation credits.",
      },
    ],
    related: ["webp-to-png", "png-to-webp", "image-compressor"],
  },
  {
    id: "webp-to-png",
    route: "/webp-to-png",
    kind: "convert",
    title: "WebP to PNG Converter",
    shortTitle: "WebP to PNG",
    eyebrow: "WEBP TO PNG",
    description: "Convert WebP images to PNG locally when you need lossless or transparent output.",
    seo: {
      title: "WebP to PNG Converter | Convert WebP Images Locally",
      description:
        "Convert WebP to PNG in your browser without uploading files. Keep transparency and download PNG output instantly.",
    },
    inputHint: "Upload WebP images or any image your browser can read.",
    primaryAction: "Convert to PNG",
    fixedOutputFormat: "image/png",
    preferredOutputFormat: "image/png",
    examples: [
      {
        title: "Transparent assets",
        body: "Convert WebP graphics into PNG files for design tools.",
      },
      {
        title: "Archive-safe copies",
        body: "Create PNG outputs for tools that prefer lossless images.",
      },
    ],
    faqs: [
      {
        question: "Will transparency be preserved?",
        answer: "Yes, PNG output preserves transparency when the source image has it.",
      },
      {
        question: "Is WebP decoding done on Berryon servers?",
        answer: "No. Your browser reads the image locally.",
      },
    ],
    related: ["webp-to-jpg", "image-converter", "png-to-webp"],
  },
  {
    id: "webp-to-jpg",
    route: "/webp-to-jpg",
    kind: "convert",
    title: webpToJpg.title,
    shortTitle: webpToJpg.shortTitle,
    eyebrow: webpToJpg.eyebrow,
    description: webpToJpg.description,
    seo: webpToJpg.seo,
    inputHint: webpToJpg.inputHint,
    primaryAction: webpToJpg.primaryAction,
    fixedOutputFormat: "image/jpeg",
    preferredOutputFormat: "image/jpeg",
    examples: webpToJpg.examples,
    faqs: webpToJpg.faqs,
    proofs: webpToJpg.proofs,
    ui: webpToJpg.ui,
    related: ["webp-to-png", "jpg-to-png", "image-compressor"],
  },
  {
    id: "png-to-webp",
    route: "/png-to-webp",
    kind: "convert",
    title: "PNG to WebP Converter",
    shortTitle: "PNG to WebP",
    eyebrow: "PNG TO WEBP",
    description: "Convert PNG images to WebP locally for lighter web delivery.",
    seo: {
      title: "PNG to WebP Converter | Convert PNG Images Locally",
      description:
        "Convert PNG to WebP in your browser. Reduce web image weight without uploading files to a server.",
    },
    inputHint: "Upload PNG images or any browser-readable image.",
    primaryAction: "Convert to WebP",
    fixedOutputFormat: "image/webp",
    preferredOutputFormat: "image/webp",
    examples: [
      {
        title: "Website assets",
        body: "Create WebP exports for product pages, docs, and landing pages.",
      },
      { title: "Transparent UI images", body: "Keep alpha-friendly assets lighter for web use." },
    ],
    faqs: [
      {
        question: "Is WebP smaller than PNG?",
        answer: "Often yes, especially for screenshots and photographic images.",
      },
      {
        question: "Can WebP keep transparency?",
        answer: "Yes. Browser WebP export supports alpha on modern browsers.",
      },
    ],
    related: ["webp-to-png", "image-compressor", "image-converter"],
  },
  {
    id: "jpg-to-png",
    route: "/jpg-to-png",
    kind: "convert",
    title: "JPG to PNG Converter",
    shortTitle: "JPG to PNG",
    eyebrow: "JPG TO PNG",
    description:
      "Convert JPG images to PNG locally when a design tool or upload form expects PNG files.",
    seo: {
      title: "JPG to PNG Converter | Convert JPEG to PNG Locally",
      description:
        "Convert JPG to PNG in your browser with no upload. Create PNG copies for design and editing tools.",
    },
    inputHint: "Upload JPG images or any image your browser can read.",
    primaryAction: "Convert to PNG",
    fixedOutputFormat: "image/png",
    preferredOutputFormat: "image/png",
    examples: [
      {
        title: "Design handoff",
        body: "Create PNG copies for tools or templates that expect PNG assets.",
      },
      {
        title: "Canvas prep",
        body: "Prepare a clean PNG before arranging the asset on Berryon canvas.",
      },
    ],
    faqs: [
      {
        question: "Does JPG to PNG improve quality?",
        answer:
          "No. It changes the container format but cannot restore detail lost in the original JPG.",
      },
      {
        question: "Can I batch convert JPG files?",
        answer: "Yes. Select several files and download each PNG output.",
      },
    ],
    related: ["webp-to-jpg", "image-converter", "batch-image-cropper"],
  },
  {
    id: "image-resizer",
    route: "/image-resizer",
    aliases: ["/bulk-image-resizer"],
    kind: "resize",
    title: "Image Resizer",
    shortTitle: "Resizer",
    eyebrow: "BULK RESIZE",
    description:
      "Resize one image or a whole batch by width, height, or percentage without sending files to a server.",
    seo: {
      title: "Image Resizer Online | Resize Images in Your Browser",
      description:
        "Resize images locally by pixels or percentage. Batch resize PNG, JPG, and WebP files without upload or credits.",
    },
    inputHint: "Upload one or more images, then set width, height, or scale.",
    primaryAction: "Resize images",
    preferredOutputFormat: "image/webp",
    examples: [
      {
        title: "Storefront image limits",
        body: "Resize product shots to exact platform width rules.",
      },
      {
        title: "Batch thumbnail prep",
        body: "Create smaller images for docs, social previews, and galleries.",
      },
    ],
    faqs: [
      {
        question: "Can I keep the original aspect ratio?",
        answer: "Yes. Leave height empty or keep aspect ratio enabled.",
      },
      {
        question: "Does resizing require login?",
        answer: "No. Local resizing works without an account.",
      },
    ],
    related: ["batch-image-cropper", "image-compressor", "png-to-webp"],
  },
];
