export interface ExploreMasonrySource {
  id: string;
  coverWidth: number | null;
  coverHeight: number | null;
}

export interface ExploreMasonryOptions {
  containerWidth: number;
  gap?: number;
  minColumnWidth?: number;
  maxColumns?: number;
  captionHeight?: number;
  minImageHeight?: number;
  maxImageHeight?: number;
}

export interface ExploreMasonryItem<TWork extends ExploreMasonrySource> {
  work: TWork;
  index: number;
  column: number;
  left: number;
  top: number;
  width: number;
  height: number;
  imageHeight: number;
}

export interface ExploreMasonryLayout<TWork extends ExploreMasonrySource> {
  items: ExploreMasonryItem<TWork>[];
  columnCount: number;
  columnWidth: number;
  totalHeight: number;
}

const DEFAULT_GAP = 16;
const DEFAULT_MIN_COLUMN_WIDTH = 252;
const DEFAULT_MAX_COLUMNS = 4;
const DEFAULT_CAPTION_HEIGHT = 76;
const DEFAULT_MIN_IMAGE_HEIGHT = 156;
const DEFAULT_MAX_IMAGE_HEIGHT = 520;
const FALLBACK_ASPECT_RATIO = 4 / 3;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(value, max));
}

function getNumber(value: number | undefined, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export function getExploreMasonryColumnCount(options: ExploreMasonryOptions): number {
  const gap = getNumber(options.gap, DEFAULT_GAP);
  const minColumnWidth = getNumber(options.minColumnWidth, DEFAULT_MIN_COLUMN_WIDTH);
  const maxColumns = Math.max(1, Math.floor(getNumber(options.maxColumns, DEFAULT_MAX_COLUMNS)));
  const containerWidth = Math.max(0, options.containerWidth);

  if (containerWidth <= 0) return 1;

  const count = Math.floor((containerWidth + gap) / (minColumnWidth + gap));
  return clamp(count || 1, 1, maxColumns);
}

export function getExploreMasonryImageHeight(
  item: ExploreMasonrySource,
  columnWidth: number,
  options: Pick<ExploreMasonryOptions, "minImageHeight" | "maxImageHeight"> = {},
): number {
  const minImageHeight = getNumber(options.minImageHeight, DEFAULT_MIN_IMAGE_HEIGHT);
  const maxImageHeight = getNumber(options.maxImageHeight, DEFAULT_MAX_IMAGE_HEIGHT);
  const aspectRatio =
    item.coverWidth && item.coverHeight
      ? item.coverWidth / item.coverHeight
      : FALLBACK_ASPECT_RATIO;
  const rawHeight = columnWidth / aspectRatio;
  return Math.round(clamp(rawHeight, minImageHeight, maxImageHeight));
}

export function buildExploreMasonryLayout<TWork extends ExploreMasonrySource>(
  works: TWork[],
  options: ExploreMasonryOptions,
): ExploreMasonryLayout<TWork> {
  const gap = getNumber(options.gap, DEFAULT_GAP);
  const captionHeight = getNumber(options.captionHeight, DEFAULT_CAPTION_HEIGHT);
  const columnCount = getExploreMasonryColumnCount(options);
  const columnWidth = Math.max(
    0,
    Math.floor((Math.max(0, options.containerWidth) - gap * (columnCount - 1)) / columnCount),
  );
  const columnHeights = Array.from({ length: columnCount }, () => 0);

  const items = works.map((work, index) => {
    const column = columnHeights.indexOf(Math.min(...columnHeights));
    const imageHeight = getExploreMasonryImageHeight(work, columnWidth, options);
    const height = imageHeight + captionHeight;
    const top = columnHeights[column];
    const left = column * (columnWidth + gap);

    columnHeights[column] += height + gap;

    return {
      work,
      index,
      column,
      left,
      top,
      width: columnWidth,
      height,
      imageHeight,
    };
  });

  return {
    items,
    columnCount,
    columnWidth,
    totalHeight: Math.max(0, ...columnHeights) - (items.length > 0 ? gap : 0),
  };
}

export function getVisibleExploreMasonryItems<TWork extends ExploreMasonrySource>(
  items: ExploreMasonryItem<TWork>[],
  viewportTop: number,
  viewportBottom: number,
  overscan = 640,
): ExploreMasonryItem<TWork>[] {
  const start = viewportTop - overscan;
  const end = viewportBottom + overscan;
  return items.filter((item) => item.top + item.height >= start && item.top <= end);
}
