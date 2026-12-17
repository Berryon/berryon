const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const validId = (id) => typeof id === "string" && uuid.test(id);

function findMedia(workspaces, id) {
  for (const { images, canvasData } of workspaces) {
    const copy = images.find((image) => image.id === id);
    if (copy) return { ...copy, type: copy.mediaType, title: copy.originalFileName };
    const node = canvasData.nodes?.find((item) => item.media?.id === id);
    if (node) return { ...node.media, type: node.type, title: node.title, r2Url: node.media.url };
    const store = canvasData.document?.store;
    if (!store) continue;
    const shape = Object.values(store).find((item) => item.meta?.imageId === id);
    const asset = store[shape?.props?.assetId]?.props;
    if (shape && asset)
      return {
        type: shape.type,
        title: shape.meta.name,
        r2Url: asset.src,
        width: asset.w,
        height: asset.h,
      };
  }
}

async function localFile({ type, r2Url }, origin, change) {
  if (typeof r2Url !== "string" || !r2Url.startsWith(`${origin}/`)) return;
  const path = r2Url.slice(origin.length);
  if (type === "image" && /^\/examples\/media\/(coffee|orbit|serum)\.webp$/.test(path))
    return { mimeType: "image/webp" };
  if (type === "video" && /^\/examples\/media\/(orbit|serum)-[12]\.mp4$/.test(path))
    return { mimeType: "video/mp4" };
  const key = path.slice("/local-media/".length);
  if (!path.startsWith("/local-media/") || !validId(key)) return;
  const file = await change(`media:${key}`);
  if (file?.type.startsWith(`${type}/`)) return { mimeType: file.type, fileSize: file.size };
}

export async function library(request, path, { change, projects, data, fail, origin }) {
  const invalid = () => fail("Invalid local asset request", "BAD_REQUEST", 400);
  const missing = () => fail("Local media unavailable", "NOT_FOUND", 404);
  if (request.method !== "POST") return invalid();
  const input = await request.json().catch(() => null);
  if (!input || input.teamId != null || input.folderId != null) return invalid();
  if (path === "/assets/delete") {
    const { assetIds } = input;
    if (
      !Array.isArray(assetIds) ||
      !assetIds.length ||
      assetIds.length > 50 ||
      !assetIds.every(validId)
    )
      return invalid();
    const ids = new Set(assetIds);
    let deleted = 0;
    await change("assets", (items = []) => {
      const kept = items.filter((item) => !ids.has(item.id));
      deleted = items.length - kept.length;
      return kept;
    });
    return data({ deleted });
  }
  const copy = path === "/assets/copy-to-canvas";
  const id = copy ? input.assetId : input.aiImageId;
  if (
    copy
      ? !validId(id) || !validId(input.projectId)
      : path !== "/assets/save-from-canvas" || typeof id !== "string" || !id
  )
    return invalid();
  if (
    input.title !== undefined &&
    (typeof input.title !== "string" || !input.title || input.title.length > 255)
  )
    return invalid();
  const workspaces = await projects();
  const project = copy ? workspaces.find((row) => row.id === input.projectId) : workspaces[0];
  if (!project) return missing();
  const source =
    (!copy && findMedia(workspaces, id)) ||
    (await change("assets"))?.find((item) => item.id === id);
  if (!source) return missing();
  if (source.type !== "image" && source.type !== "video") return invalid();
  const file = await localFile(source, origin, change);
  if (!file) return missing();
  const now = new Date().toISOString();
  const media = {
    id: crypto.randomUUID(),
    userId: project.userId,
    r2Url: source.r2Url,
    width: source.width ?? 0,
    height: source.height ?? 0,
    duration: source.duration ?? null,
    ...file,
    createdAt: now,
    updatedAt: now,
  };
  if (copy) {
    const image = {
      ...media,
      projectId: project.id,
      originalFileName: source.title,
      source: "upload",
      mediaType: source.type,
      status: "completed",
    };
    const saved = await change(project.key, (current) =>
      current?.id === project.id ? { ...current, images: [image, ...current.images] } : current,
    );
    return saved?.id === project.id ? data(image, 201) : missing();
  }
  const asset = {
    ...media,
    sourceAiImageId: id,
    title: input.title ?? source.title ?? `Untitled ${source.type}`,
    type: source.type,
    folderId: null,
  };
  await change("assets", (items = []) => [asset, ...items]);
  return data(asset, 201);
}
