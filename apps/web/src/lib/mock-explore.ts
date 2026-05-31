import type {
  ExploreCategory,
  ExploreWorkSummary,
  ListExploreCategoriesResponse,
  ListExploreWorks,
  ListExploreWorksResponse,
} from "@repo/shared";

type StorageLike = Pick<Storage, "getItem" | "removeItem" | "setItem">;

const MOCK_EXPLORE_STORAGE_KEY = "berryon:mock-explore";
const MOCK_EXPLORE_QUERY_PARAM = "_mockExplore";
const MOCK_EXPLORE_TOTAL = 144;
const MOCK_DELAY_MS = 260;

const MOCK_CATEGORIES = [
  {
    slug: "brand-visuals",
    labelEn: "Brand & Visual Systems",
    labelZh: "品牌与视觉系统",
    descriptionEn: "Mock brand systems, launch posters, and key visual boards.",
    descriptionZh: "用于验证的品牌系统、发布海报与主视觉案例。",
  },
  {
    slug: "ecommerce-product",
    labelEn: "E-commerce Product Images",
    labelZh: "电商商品图",
    descriptionEn: "Mock product stills and listing assets.",
    descriptionZh: "用于验证的商品图与列表素材。",
  },
  {
    slug: "paid-ad-creative",
    labelEn: "Paid Ad Creatives",
    labelZh: "投放广告素材",
    descriptionEn: "Mock ad frames and campaign variants.",
    descriptionZh: "用于验证的广告首帧与活动变体。",
  },
  {
    slug: "creator-content",
    labelEn: "Creator Content Assets",
    labelZh: "创作者内容素材",
    descriptionEn: "Mock creator covers and social assets.",
    descriptionZh: "用于验证的封面与社媒素材。",
  },
] as const;

const MOCK_COVER_URLS = [
  "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1497366754035-f200968a6e72?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1518005020951-eccb494ad742?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1483058712412-4245e9b90334?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1497215728101-856f4ea42174?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1500534314209-a25ddb2bd429?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1494526585095-c41746248156?auto=format&fit=crop&w=1200&q=80",
];

const MOCK_RATIOS = [
  { width: 1024, height: 1024 },
  { width: 1024, height: 1365 },
  { width: 1365, height: 1024 },
  { width: 1200, height: 1600 },
  { width: 1600, height: 1000 },
];

function getViteDevFlag(): boolean {
  return Boolean((import.meta as ImportMeta & { env?: { DEV?: boolean } }).env?.DEV);
}

function getSearchValue(search?: string): string {
  if (search !== undefined) return search;
  if (typeof window === "undefined") return "";
  return window.location.search;
}

function getStorage(storage?: StorageLike): StorageLike | null {
  if (storage) return storage;
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function getMockParam(search: string): string | null {
  return new URLSearchParams(search).get(MOCK_EXPLORE_QUERY_PARAM);
}

function isDisabledValue(value: string): boolean {
  return ["0", "false", "off", "local"].includes(value.trim().toLowerCase());
}

export function shouldUseMockExplore(
  search?: string,
  storage?: StorageLike,
  allowed = getViteDevFlag(),
): boolean {
  if (!allowed) return false;

  const storageAdapter = getStorage(storage);
  const param = getMockParam(getSearchValue(search));

  if (param !== null) {
    const enabled = !isDisabledValue(param);
    try {
      if (enabled) storageAdapter?.setItem(MOCK_EXPLORE_STORAGE_KEY, "true");
      else storageAdapter?.removeItem(MOCK_EXPLORE_STORAGE_KEY);
    } catch {
      // Ignore storage failures; query param should still work for this page.
    }
    return enabled;
  }

  try {
    return storageAdapter?.getItem(MOCK_EXPLORE_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function mockId(prefix: string, index: number): string {
  return `00000000-0000-4000-${prefix}-${index.toString(16).padStart(12, "0")}`;
}

function createMockWork(index: number): ExploreWorkSummary {
  const category = MOCK_CATEGORIES[index % MOCK_CATEGORIES.length];
  const ratio = MOCK_RATIOS[index % MOCK_RATIOS.length];
  const updatedAt = new Date(Date.UTC(2026, 4, 31, 9, 0, 0) - index * 60_000).toISOString();

  return {
    id: mockId("8000", index + 1),
    slug: `mock-explore-work-${index + 1}`,
    title: `Mock Explore Work ${String(index + 1).padStart(3, "0")}`,
    description: null,
    category: "showcase",
    publicCategorySlug: category.slug,
    tags: ["mock", category.slug],
    coverAssetId: mockId("9000", index + 1),
    coverUrl: MOCK_COVER_URLS[index % MOCK_COVER_URLS.length],
    coverWidth: ratio.width,
    coverHeight: ratio.height,
    mediaCount: 1 + (index % 4),
    remixAllowed: index % 5 !== 0,
    author: {
      id: `mock-author-${(index % 6) + 1}`,
      name: null,
      image: null,
    },
    createdAt: updatedAt,
    updatedAt,
  };
}

const MOCK_WORKS = Array.from({ length: MOCK_EXPLORE_TOTAL }, (_, index) => createMockWork(index));

function parseMockCursor(cursor: string | null | undefined): number {
  if (!cursor?.startsWith("mock:")) return 0;
  const offset = Number.parseInt(cursor.slice("mock:".length), 10);
  return Number.isFinite(offset) && offset >= 0 ? offset : 0;
}

export function getMockExploreCategories(): ListExploreCategoriesResponse {
  return {
    categories: MOCK_CATEGORIES.map<ExploreCategory>((category, index) => ({
      ...category,
      sortOrder: index,
      isActive: true,
    })),
  };
}

export function listMockExploreWorks(
  input: Partial<ListExploreWorks> = {},
): ListExploreWorksResponse {
  const size = Math.min(Math.max(input.size ?? 20, 1), 50);
  const offset = parseMockCursor(input.cursor);
  const filtered = MOCK_WORKS.filter((work) => {
    if (input.category && work.category !== input.category) return false;
    if (input.publicCategorySlug && work.publicCategorySlug !== input.publicCategorySlug) {
      return false;
    }
    if (input.tag && !work.tags.includes(input.tag)) return false;
    return true;
  });
  const works = filtered.slice(offset, offset + size);
  const nextOffset = offset + size;

  return {
    works,
    nextCursor: nextOffset < filtered.length ? `mock:${nextOffset}` : null,
  };
}

export async function getMockExploreCategoriesWithDelay(): Promise<ListExploreCategoriesResponse> {
  await new Promise((resolve) => setTimeout(resolve, MOCK_DELAY_MS));
  return getMockExploreCategories();
}

export async function listMockExploreWorksWithDelay(
  input: Partial<ListExploreWorks> = {},
): Promise<ListExploreWorksResponse> {
  await new Promise((resolve) => setTimeout(resolve, MOCK_DELAY_MS));
  return listMockExploreWorks(input);
}
