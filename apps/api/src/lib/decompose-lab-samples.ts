import { MEDIA_CANONICAL_CDN_HOST } from "@repo/shared";
import sharp from "sharp";
import type { IR2Service } from "../services/types";

const SAMPLE_VERSION = "v2-real";
const MAX_EDGE = 1600;

export type DecomposeLabSample = {
  id: string;
  title: string;
  description: string;
  expectedElements: string[];
  imageUrl: string;
  width: number;
  height: number;
  sourcePageUrl: string;
  sourceLabel: string;
  licenseLabel: string;
};

type SampleDefinition = Omit<DecomposeLabSample, "imageUrl" | "width" | "height"> & {
  sourceImageUrl: string;
};

type FetchImage = (url: string) => Promise<Buffer>;

const REAL_SAMPLES: SampleDefinition[] = [
  {
    id: "skincare-product-packaging",
    title: "Skincare product packaging",
    description:
      "Real product mockup with bottles, box, printed labels, shadows, and clean studio background.",
    expectedElements: ["large bottle", "small bottle", "box", "printed labels", "shadow"],
    sourcePageUrl:
      "https://unsplash.com/photos/a-bottle-of-skin-care-product-next-to-a-box-bHIL4XYmqps",
    sourceImageUrl:
      "https://images.unsplash.com/photo-1711985220300-3a51676e466e?auto=format&fit=crop&fm=jpg&q=80&w=1800",
    sourceLabel: "Unsplash / Mockup Free",
    licenseLabel: "Unsplash License",
  },
  {
    id: "creator-workspace-flatlay",
    title: "Creator workspace flat lay",
    description: "Real desk photo with laptop, notebook, coffee, watch, earbuds, and plant.",
    expectedElements: ["laptop", "notebook", "coffee", "watch", "plant", "earbuds"],
    sourcePageUrl:
      "https://unsplash.com/photos/flat-lay-photography-of-macbook-coffee-filled-cup-book-and-wristwatch-H29h6a8j8QM",
    sourceImageUrl:
      "https://images.unsplash.com/photo-1508105859382-b487af436eff?auto=format&fit=crop&fm=jpg&q=80&w=1800",
    sourceLabel: "Unsplash / Ben Kolde",
    licenseLabel: "Unsplash License",
  },
  {
    id: "cafe-menu-signage",
    title: "Cafe menu signage",
    description:
      "Real illuminated cafe menu board with dense text, illustrations, perspective, and reflections.",
    expectedElements: [
      "menu board",
      "drink illustrations",
      "text blocks",
      "counter",
      "side poster",
    ],
    sourcePageUrl:
      "https://unsplash.com/photos/juice-and-coffee-menu-board-with-bubble-tea-options-SyJwj7rMEbk",
    sourceImageUrl:
      "https://images.unsplash.com/photo-1762898841702-244e320da5b1?auto=format&fit=crop&fm=jpg&q=80&w=1800",
    sourceLabel: "Unsplash / Zoshua Colah",
    licenseLabel: "Unsplash License",
  },
  {
    id: "fashion-accessory-flatlay",
    title: "Fashion accessory flat lay",
    description:
      "Real styling flat lay with folded shirt, eyeglasses, wallet, shoes, lighter, and perfume.",
    expectedElements: ["shirt", "glasses", "wallet", "shoes", "lighter", "perfume"],
    sourcePageUrl:
      "https://unsplash.com/photos/flat-lay-of-mens-accessories-and-clothing-VlgJiE4KQKg",
    sourceImageUrl:
      "https://images.unsplash.com/photo-1761896902115-49793a359daf?auto=format&fit=crop&fm=jpg&q=80&w=1800",
    sourceLabel: "Unsplash / Vooglam Eyewear",
    licenseLabel: "Unsplash License",
  },
];

async function defaultFetchImage(url: string): Promise<Buffer> {
  const response = await fetch(url, { headers: { Accept: "image/*,*/*" } });
  if (!response.ok) {
    throw new Error(`Failed to download sample image: HTTP ${response.status}`);
  }
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.startsWith("image/")) {
    throw new Error(`Sample image URL returned ${contentType || "unknown content type"}`);
  }
  return Buffer.from(await response.arrayBuffer());
}

async function normalizeSampleImage(buffer: Buffer) {
  const output = await sharp(buffer)
    .rotate()
    .resize({
      width: MAX_EDGE,
      height: MAX_EDGE,
      fit: "inside",
      withoutEnlargement: true,
    })
    .jpeg({ quality: 88, mozjpeg: true })
    .toBuffer();
  const metadata = await sharp(output).metadata();

  return {
    data: output,
    width: metadata.width ?? 0,
    height: metadata.height ?? 0,
  };
}

function sampleKey(sampleId: string) {
  return `dev/decompose-lab/${SAMPLE_VERSION}/${sampleId}.jpg`;
}

function cdnUrlForKey(key: string) {
  const cdnDomain = process.env.R2_CDN_DOMAIN || MEDIA_CANONICAL_CDN_HOST;
  return `https://${cdnDomain}/${key}`;
}

export async function ensureDecomposeLabSamples(
  r2Service: Pick<IR2Service, "headObject" | "isConfigured" | "upload">,
  options: { fetchImage?: FetchImage } = {},
): Promise<DecomposeLabSample[]> {
  if (!r2Service.isConfigured()) {
    throw new Error("R2 storage is not configured");
  }

  const fetchImage = options.fetchImage ?? defaultFetchImage;

  return Promise.all(
    REAL_SAMPLES.map(async (sample) => {
      const key = sampleKey(sample.id);
      const existing = await r2Service.headObject(key);

      if (existing) {
        return {
          ...sample,
          imageUrl: cdnUrlForKey(key),
          width: 0,
          height: 0,
        };
      }

      const image = await normalizeSampleImage(await fetchImage(sample.sourceImageUrl));
      const upload = await r2Service.upload({
        key,
        data: image.data,
        contentType: "image/jpeg",
        metadata: {
          purpose: "decompose-lab-real-sample",
          sampleId: sample.id,
          version: SAMPLE_VERSION,
          source: sample.sourceLabel,
        },
      });

      return {
        ...sample,
        imageUrl: upload.url,
        width: image.width,
        height: image.height,
      };
    }),
  );
}
