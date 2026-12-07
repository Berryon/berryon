import type { BrowserImageToolPage } from "./browser-image-tools";

export const utilityBrowserImageToolPages: readonly BrowserImageToolPage[] = [
  {
    id: "image-compressor",
    route: "/image-compressor",
    kind: "compress",
    title: "Image Compressor",
    shortTitle: "Compressor",
    eyebrow: "COMPRESS",
    description: "Compress JPG or WebP images locally with a quality slider and size comparison.",
    seo: {
      title: "Image Compressor Online | Compress Images Locally",
      description:
        "Compress images in your browser with no upload. Reduce JPG and WebP file size before sharing or publishing.",
    },
    inputHint: "Upload images, choose JPG or WebP, and set compression quality.",
    primaryAction: "Compress images",
    preferredOutputFormat: "image/webp",
    examples: [
      {
        title: "Upload limits",
        body: "Shrink oversized images before submitting them to web forms.",
      },
      {
        title: "Faster pages",
        body: "Create lighter campaign assets before placing them on a site.",
      },
    ],
    faqs: [
      {
        question: "Does compression happen on Berryon servers?",
        answer: "No. The browser re-encodes the image locally.",
      },
      {
        question: "Which output is best?",
        answer: "WebP is usually smaller for web use. JPG is best for older compatibility.",
      },
    ],
    related: ["image-resizer", "png-to-webp", "remove-exif-metadata"],
  },
  {
    id: "remove-exif-metadata",
    route: "/remove-exif-metadata",
    kind: "metadata",
    title: "Remove EXIF Metadata",
    shortTitle: "Remove EXIF",
    eyebrow: "PRIVACY",
    description: "Strip image metadata by re-exporting a clean local copy before sharing online.",
    seo: {
      title: "Remove EXIF Metadata Online | Strip Image Metadata Locally",
      description:
        "Remove EXIF metadata from images in your browser. Create clean PNG, JPG, or WebP copies without uploading files.",
    },
    inputHint: "Upload images and export clean copies with visible pixels preserved.",
    primaryAction: "Remove metadata",
    preferredOutputFormat: "image/jpeg",
    examples: [
      {
        title: "Private sharing",
        body: "Create a clean copy before sending images outside your team.",
      },
      {
        title: "Public upload prep",
        body: "Remove camera and location metadata before publishing.",
      },
    ],
    faqs: [
      {
        question: "How does Berryon remove EXIF?",
        answer:
          "It redraws the image onto a browser canvas and exports a new file without the original metadata container.",
      },
      {
        question: "Will pixels change?",
        answer: "PNG keeps lossless pixels. JPG and WebP may change slightly depending on quality.",
      },
    ],
    related: ["image-compressor", "image-converter", "jpg-to-png"],
  },
  {
    id: "favicon-generator",
    route: "/favicon-generator",
    aliases: ["/app-icon-generator"],
    kind: "favicon",
    title: "Favicon Generator",
    shortTitle: "Favicon",
    eyebrow: "ICON EXPORT",
    description: "Generate common favicon and app icon PNG sizes from a single source image.",
    seo: {
      title: "Favicon Generator | Create App Icons Locally",
      description:
        "Generate favicon and app icon PNG sizes in your browser. Export 16, 32, 48, 180, 192, and 512 px icons without upload.",
    },
    inputHint: "Upload a square-ish logo or source image. Berryon exports multiple icon sizes.",
    primaryAction: "Generate icons",
    preferredOutputFormat: "image/png",
    examples: [
      { title: "Website favicon set", body: "Create small PNG favicon sizes from a logo." },
      {
        title: "App icon preview",
        body: "Export larger 180, 192, and 512 px icons for app manifests.",
      },
    ],
    faqs: [
      {
        question: "Does this create an ICO file?",
        answer:
          "This first version exports common PNG icon sizes, which cover many modern web and app requirements.",
      },
      {
        question: "Should the source be square?",
        answer:
          "A square source works best. Non-square images are center-cropped into square icons.",
      },
    ],
    related: ["batch-image-cropper", "image-resizer", "image-converter"],
  },
  {
    id: "rotate-image",
    route: "/rotate-image",
    aliases: ["/flip-image"],
    kind: "transform",
    title: "Rotate Image",
    shortTitle: "Rotate / flip",
    eyebrow: "TRANSFORM",
    description: "Rotate or flip images locally, then download clean PNG, JPG, or WebP output.",
    seo: {
      title: "Rotate Image Online | Flip Images Locally",
      description:
        "Rotate and flip images in your browser without uploading them. Batch transform PNG, JPG, and WebP files.",
    },
    inputHint: "Upload images, choose rotation and flip direction, then export.",
    primaryAction: "Transform images",
    preferredOutputFormat: "image/png",
    examples: [
      { title: "Fix orientation", body: "Rotate sideways photos before uploading them elsewhere." },
      { title: "Mirror variants", body: "Flip graphics or product photos for layout tests." },
    ],
    faqs: [
      {
        question: "Can I rotate many images?",
        answer: "Yes. The same rotation and flip settings apply to every selected file.",
      },
      {
        question: "Are files uploaded?",
        answer: "No. Transformations run entirely in the browser.",
      },
    ],
    related: ["image-resizer", "batch-image-cropper", "image-converter"],
  },
  {
    id: "image-color-picker",
    route: "/image-color-picker",
    aliases: ["/palette-extractor"],
    kind: "palette",
    title: "Image Color Picker",
    shortTitle: "Color picker",
    eyebrow: "PALETTE",
    description: "Extract a readable color palette from an image and download HEX values.",
    seo: {
      title: "Image Color Picker | Extract a Palette from an Image",
      description:
        "Pick colors from an image and extract HEX palettes locally in your browser. No image upload required.",
    },
    inputHint: "Upload an image and Berryon samples a palette locally.",
    primaryAction: "Extract palette",
    preferredOutputFormat: "image/png",
    examples: [
      {
        title: "Brand mood capture",
        body: "Pull a palette from product photography or campaign art.",
      },
      {
        title: "Design system input",
        body: "Download HEX values before continuing in a canvas project.",
      },
    ],
    faqs: [
      {
        question: "How are colors selected?",
        answer:
          "Berryon samples the image on a small canvas, groups nearby colors, and returns the strongest swatches.",
      },
      {
        question: "Can I download the palette?",
        answer: "Yes. The result includes a text file with HEX values.",
      },
    ],
    related: ["favicon-generator", "batch-image-cropper", "image-converter"],
  },
  {
    id: "split-image",
    route: "/split-image",
    aliases: ["/slice-image"],
    kind: "split",
    title: "Split Image",
    shortTitle: "Split / slice",
    eyebrow: "SPLIT",
    description:
      "Split long images into clean parts by target height, or cut a source into rows and columns.",
    seo: {
      title: "Split Image Online | Slice Long Images Locally",
      description:
        "Split images in your browser without upload. Slice long screenshots, posters, and social graphics into downloadable parts.",
    },
    inputHint: "Upload one or more images, then choose a slice height or grid split.",
    primaryAction: "Split images",
    preferredOutputFormat: "image/png",
    examples: [
      {
        title: "Long screenshot slicing",
        body: "Cut a long page capture into clean scrollable sections.",
      },
      {
        title: "Social carousel prep",
        body: "Split a wide or tall design into multiple ordered image parts.",
      },
    ],
    faqs: [
      {
        question: "Can this split very tall images?",
        answer: "Yes. Use a target part height to create ordered slices from top to bottom.",
      },
      {
        question: "Does splitting change the image?",
        answer: "Only the boundaries change. Each part is rendered from the original pixels.",
      },
    ],
    related: ["batch-image-cropper", "image-resizer", "image-converter"],
  },
  {
    id: "sprite-sheet-maker",
    route: "/sprite-sheet-maker",
    kind: "sprite",
    title: "Free Online Sprite Sheet Maker",
    shortTitle: "Sprite sheet maker",
    eyebrow: "FRAMES TO ATLAS",
    description:
      "Pack PNG, JPG, or WebP frames into one PNG atlas and a JSON coordinate file. Free, in your browser, with no upload and no credits.",
    seo: {
      title: "Sprite Sheet Maker | Free Online PNG Atlas + JSON",
      description:
        "Pack PNG, JPG, or WebP frames into a PNG atlas and JSON. Free online sprite sheet maker that runs in your browser, with no upload and no credits.",
    },
    inputHint: "Choose two or more PNG, JPG, or WebP frames. Their order is the animation order.",
    primaryAction: "Build sprite sheet",
    fixedOutputFormat: "image/png",
    preferredOutputFormat: "image/png",
    examples: [
      {
        title: "Game atlas",
        body: "Pack walk, run, or idle frames you already have into one transparent PNG.",
      },
      {
        title: "Strips",
        body: "One horizontal row or one vertical column, instead of a grid.",
      },
      {
        title: "JSON coordinates",
        body: "Each frame's x, y, width, and height, saved next to the PNG.",
      },
      {
        title: "Animation timing",
        body: "Play the frames you uploaded at the FPS you set, then export.",
      },
    ],
    faqs: [
      {
        question: "Is this sprite sheet maker free and online?",
        answer:
          "Yes. Open the page and pack frames in your browser. It needs no account, credits, or file upload.",
      },
      {
        question: "Do my frames stay on this device?",
        answer:
          "Yes. Loading, the playable preview, packing, and the PNG and JSON download all stay in your browser.",
      },
      {
        question: "Does it create walk cycles or AI motion?",
        answer:
          "No. It packs PNG, JPG, or WebP frames you already have, or the pre-drawn robot example. It does not invent poses, walk cycles, or video.",
      },
      {
        question: "Is a sprite sheet generator the same thing?",
        answer:
          "On this page it means a packer: frames in, one atlas out. It does not generate new animation.",
      },
      {
        question: "What does the export include?",
        answer:
          "One transparent PNG atlas and one JSON file with each frame's position and source size.",
      },
      {
        question: "Can I export a strip instead of a grid?",
        answer:
          "Yes. Choose a grid, one horizontal row, or one vertical column. Grid mode also sets the column count, and you can reorder frames before packing.",
      },
      {
        question: "Will Phaser, Unity, or Godot load the JSON as a preset?",
        answer:
          "No. The JSON lists frame coordinates and is not an engine preset. Phaser 3 can load a uniform PNG using frame width, height, and spacing. Adapt the rectangles if another engine wants its own atlas format.",
      },
      {
        question: "What if the frames differ in size, or I only have a GIF?",
        answer:
          "Different sizes are centered in a cell matching the largest frame. GIF is not supported. Export those frames as PNG, JPG, or WebP first.",
      },
    ],
    related: ["batch-image-cropper", "image-resizer", "split-image"],
  },
];
