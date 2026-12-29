import { readSample, samples } from "./catalog.js";

const zh = navigator.language.startsWith("zh");
const status = document.querySelector("[role=status]");
const gallery = document.querySelector("main");
const pending = new Map();

if (zh) {
  document.documentElement.lang = "zh-CN";
  document.title = "示例项目 · Berryon";
  document.querySelector("h1").textContent = "示例项目";
}
status.textContent = zh
  ? "选择示例，在自己的工作区创建可编辑副本并导入配套素材。"
  : "Choose a sample to create an editable copy and import its media into your library.";

function signIn() {
  status.textContent = zh
    ? "请在新标签页登录，然后返回此页选择示例。"
    : "Open the sign-in page in a new tab, then return here to choose a sample. ";
  const link = document.createElement("a");
  link.href = "/login";
  link.target = "_blank";
  link.rel = "noopener";
  link.textContent = zh ? "登录" : "Sign in";
  status.append(link);
}

async function upload(request, url, width, height, duration) {
  const source = new URL(url);
  if (source.origin !== location.origin || !source.pathname.startsWith("/examples/media/"))
    throw Error("Unknown media");
  const response = await fetch(source, { redirect: "error" });
  if (!response.ok) throw Error("Missing media");
  const blob = await response.blob();
  const file = {
    filename: source.pathname.split("/").pop(),
    fileSize: blob.size,
    contentType: blob.type,
  };
  const contentHash = crypto.subtle
    ? Array.from(
        new Uint8Array(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer())),
        (n) => n.toString(16).padStart(2, "0"),
      ).join("")
    : undefined;
  const { key, uploadUrl } = await request("/assets/presign", file);
  const result = await fetch(uploadUrl, {
    method: "PUT",
    body: blob,
    headers: { "Content-Type": blob.type },
    credentials: "omit",
    redirect: "error",
  });
  if (!result.ok) throw Error("Storage write failed");
  const asset = await request("/assets/presign/confirm", {
    ...file,
    key,
    contentHash,
    width,
    height,
    duration,
  });
  if (!asset.r2Url || !asset.id) throw Error("Invalid asset");
  return asset;
}

async function create(sample) {
  const session = await fetch("/api/auth/get-session", { cache: "no-store" });
  if (!session.ok) throw Error("Session unavailable");
  if (!(await session.json())?.user?.id) {
    const login = await fetch("/api/auth/sign-in/local-workspace", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    if (!login.ok) {
      signIn();
      return;
    }
  }
  const profile = await fetch("/api/user/me", { cache: "no-store" });
  const owner = (await profile.json()).data?.id;
  if (!profile.ok || !owner) throw Error("Profile unavailable");
  async function request(path, body, method = "POST") {
    const response = await fetch(`/api${path}`, {
      method,
      headers: { "Content-Type": "application/json", "X-Expected-User-Id": owner },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw Error("Import failed", { cause: response.status });
    const result = await response.json();
    if (!result.success) throw Error("Import failed");
    return result.data;
  }
  const flow = sample.kind === "flow";
  const canvasData = await readSample(sample.key, innerWidth, innerHeight);
  const name = zh ? sample.zh : sample.name;
  if (flow) {
    for (const { media } of canvasData.nodes) {
      if (!media) continue;
      const asset = await upload(request, media.url, media.width, media.height, media.duration);
      media.id = asset.id;
      media.url = asset.r2Url;
    }
    const project = await request("/projects", { name, canvasData });
    return `/flows/${project.id}`;
  }
  for (const record of Object.values(canvasData.document.store)) {
    if (record.typeName !== "asset") continue;
    const { src, w, h } = record.props;
    record.props.src = (await upload(request, src, w, h)).r2Url;
  }
  const target = `${owner}:${sample.key}`;
  const id = pending.get(target) ?? (await request("/projects", { name })).id;
  pending.set(target, id);
  try {
    await request(`/projects/${id}`, { canvasData, baseRevision: 0 }, "PATCH");
  } catch (error) {
    if (error.cause === 404 || error.cause === 409) pending.delete(target);
    throw error;
  }
  pending.delete(target);
  return `/canvas/${id}`;
}

for (const sample of samples) {
  const button = document.createElement("button");
  button.type = "button";
  const kind = document.createElement("small");
  kind.textContent =
    sample.kind === "canvas" ? (zh ? "设计画布" : "Design") : zh ? "视频画布" : "Video";
  const title = document.createElement("span");
  title.textContent = zh ? sample.zh : sample.name;
  button.style.setProperty(
    "--art",
    `url(/examples/media/${sample.key === "campaign" ? "serum" : sample.key}.webp)`,
  );
  const preview = document.createElement("span");
  preview.className = sample.kind;
  preview.setAttribute("aria-hidden", "true");
  const label = document.createElement("b");
  label.textContent = sample.kind === "canvas" ? sample.name.split(" · ")[0] : "▶ 0:06";
  preview.append(label);
  button.append(preview, kind, title);
  gallery.append(button);
  button.onclick = async () => {
    for (const b of gallery.children) b.disabled = true;
    status.textContent = zh ? "正在导入项目和素材…" : "Importing project and media…";
    try {
      const destination = await create(sample);
      if (destination) {
        location.assign(destination);
        return;
      }
    } catch (error) {
      if (error.cause === 401) signIn();
      else
        status.textContent = zh
          ? "导入失败，请检查登录状态和存储设置后重试。"
          : "Import failed. Check your session and storage settings, then try again.";
    }
    for (const b of gallery.children) b.disabled = false;
    status.scrollIntoView({ block: "nearest" });
  };
}
const requested = samples.findIndex(
  ({ key }) => key === new URLSearchParams(location.search).get("open"),
);
if (requested >= 0) {
  history.replaceState(null, "", location.pathname);
  gallery.children[requested].click();
}
window.addEventListener("pageshow", (event) => {
  if (event.persisted) {
    for (const b of gallery.children) b.disabled = false;
    status.textContent = zh
      ? "选择另一个示例，或再次导入新的副本。"
      : "Choose another sample or import a new copy.";
  }
});
