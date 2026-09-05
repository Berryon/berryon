import type { BrowserImageToolPage } from "./browser-image-tools";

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
        "Batch crop image files online without uploading them. Bulk crop photos locally for square, portrait, story, and custom campaign crops.",
    },
    inputHint: "Upload one or more PNG, JPG, or WebP images. Each file stays on this device.",
    primaryAction: "Crop images",
    preferredOutputFormat: "image/png",
    examples: [
      {
        title: "Marketplace square crops",
        body: "Turn a mixed product shoot into consistent 1:1 listing images.",
      },
      {
        title: "Social campaign variants",
        body: "Crop the same batch into 4:5 or 9:16 formats before deeper layout work.",
      },
      {
        title: "Crop multiple images at once",
        body: "Apply one aspect ratio across a full folder instead of cropping every photo separately.",
      },
      {
        title: "Batch crops for scans",
        body: "Trim a set of scanned pages or archive photos with consistent crop settings and file names.",
      },
      {
        title: "Profile and avatar sets",
        body: "Turn staff portraits or creator photos into consistent square crops, with top or center positioning to keep faces in frame.",
      },
      {
        title: "Property and travel galleries",
        body: "Give landscape and portrait source files one shared 4:5 or 16:9 ratio before publishing a gallery.",
      },
      {
        title: "Presentation image cleanup",
        body: "Prepare a folder of screenshots or reference images with one wide ratio before placing them into slides.",
      },
      {
        title: "Consistent blog thumbnails",
        body: "Bulk crop mixed source images to the same ratio, then use the image resizer when the CMS also requires exact pixel dimensions.",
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
          "Choose multiple images, set one aspect ratio and output format, preview the crop, then download the processed files together. Everything runs locally in your browser.",
      },
      {
        question: "Can every photo use the same crop size?",
        answer:
          "Yes. Use one square, portrait, landscape, story, or custom aspect ratio for the entire batch so the outputs stay consistent.",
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
    title: "WebP to JPG Converter",
    shortTitle: "WebP to JPG",
    eyebrow: "WEBP TO JPG",
    description:
      "Convert WebP images to JPG locally for apps and marketplaces that expect JPEG files.",
    seo: {
      title: "WebP to JPG Converter | Convert WebP to JPEG Online",
      description:
        "Convert WebP to JPG in your browser. No server upload, no signup, and no AI credits required.",
    },
    inputHint: "Upload WebP images or any browser-readable image.",
    primaryAction: "Convert to JPG",
    fixedOutputFormat: "image/jpeg",
    preferredOutputFormat: "image/jpeg",
    examples: [
      { title: "Marketplace upload", body: "Create JPG files for forms that reject WebP." },
      {
        title: "Smaller previews",
        body: "Export a flattened JPEG when transparency is not needed.",
      },
    ],
    faqs: [
      {
        question: "Can JPG keep transparency?",
        answer: "No. Transparent areas are flattened onto a white background for JPG output.",
      },
      {
        question: "Can I convert many WebP files?",
        answer: "Yes. Upload multiple files and process them as one batch.",
      },
    ],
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
