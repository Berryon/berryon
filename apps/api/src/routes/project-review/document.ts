import { editableVectorLayerSchema, layerMetadataSchema, type ReviewDocument } from "@repo/shared";

const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const visualMeta = new Set([
  "name",
  "source",
  "mediaType",
  "originalWidth",
  "originalHeight",
  "duration",
  "videoUrl",
  "textLayout",
]);
const textLayoutKeys = new Set([
  "fontId",
  "fontSize",
  "fontWeight",
  "lineHeight",
  "letterSpacing",
  "color",
  "strokeWidth",
  "strokeColor",
  "shadowBlur",
  "boxHeight",
  "verticalAlign",
]);
const textLayoutBooleanKeys = new Set(["noWrap", "italic", "underline", "uppercase"]);
function primitive(value: unknown): boolean {
  return typeof value === "string" || (typeof value === "number" && Number.isFinite(value));
}
function safeMeta(value: unknown): Record<string, unknown> {
  if (!record(value)) return {};
  const meta = Object.fromEntries(
    Object.entries(value)
      .filter(
        ([key, v]) => visualMeta.has(key) && (primitive(v) || (key === "textLayout" && record(v))),
      )
      .map(([key, v]) => [
        key,
        key === "textLayout" && record(v)
          ? Object.fromEntries(
              Object.entries(v).filter(
                ([k, item]) =>
                  (textLayoutKeys.has(k) && primitive(item)) ||
                  (textLayoutBooleanKeys.has(k) && typeof item === "boolean"),
              ),
            )
          : v,
      ]),
  );
  for (const key of ["editable", "imageStyle"]) {
    const parsed = editableVectorLayerSchema.safeParse(value[key]);
    if (parsed.success) meta[key] = parsed.data;
  }
  const imageFit = layerMetadataSchema.shape.imageFit.safeParse(value.imageFit);
  if (imageFit.success && imageFit.data) meta.imageFit = imageFit.data;
  return meta;
}
function safeProps(type: unknown, value: unknown): Record<string, unknown> {
  if (!record(value)) return {};
  if (type === "script")
    return Object.fromEntries(
      Object.entries(value).filter(([key]) => ["w", "h", "title", "content"].includes(key)),
    );
  if (type === "storyboard-table")
    return {
      w: value.w,
      h: value.h,
      title: value.title,
      rows: Array.isArray(value.rows)
        ? value.rows
            .filter(record)
            .map((row) =>
              Object.fromEntries(
                Object.entries(row).filter(
                  ([key, v]) =>
                    [
                      "id",
                      "name",
                      "timeRange",
                      "shotType",
                      "cameraWork",
                      "soundEffect",
                      "dialogue",
                      "scene",
                    ].includes(key) && typeof v === "string",
                ),
              ),
            )
        : [],
      characters: [],
      refImageIds: [],
    };
  return value;
}
export function reviewDocument(canvas: unknown): ReviewDocument {
  const document = record(canvas) && record(canvas.document) ? canvas.document : {};
  const original = record(document.store) ? document.store : {};
  const store: Record<string, unknown> = {};
  const assetIds = new Set<string>();
  for (const [id, entry] of Object.entries(original)) {
    if (
      !record(entry) ||
      !["document", "page", "shape", "binding"].includes(String(entry.typeName))
    )
      continue;
    if (
      entry.typeName === "shape" &&
      record(entry.props) &&
      typeof entry.props.assetId === "string"
    )
      assetIds.add(entry.props.assetId);
    const allowed = [
      "id",
      "typeName",
      "type",
      "name",
      "index",
      "parentId",
      "x",
      "y",
      "rotation",
      "isLocked",
      "opacity",
      "props",
      "fromId",
      "toId",
      "gridSize",
    ];
    store[id] = {
      ...Object.fromEntries(Object.entries(entry).filter(([key]) => allowed.includes(key))),
      ...(record(entry.props) ? { props: safeProps(entry.type, entry.props) } : {}),
      meta: entry.typeName === "shape" ? safeMeta(entry.meta) : {},
    };
  }
  for (const id of assetIds) {
    const asset = original[id];
    if (!record(asset) || asset.typeName !== "asset" || !record(asset.props)) continue;
    const keys =
      asset.type === "bookmark"
        ? ["title", "description", "image", "favicon", "src"]
        : ["name", "src", "w", "h", "mimeType", "isAnimated", "fileSize"];
    store[id] = {
      id,
      typeName: "asset",
      type: asset.type,
      props: Object.fromEntries(
        Object.entries(asset.props).filter(
          ([key, value]) =>
            keys.includes(key) &&
            (asset.type === "bookmark"
              ? typeof value === "string" || (key === "src" && value === null)
              : primitive(value) || typeof value === "boolean" || value === null),
        ),
      ),
      meta: {},
    };
  }
  return { store, schema: document.schema ?? { schemaVersion: 2, sequences: {} } };
}
