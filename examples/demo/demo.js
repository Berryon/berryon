import { samples } from "../catalog.js";

const zh = navigator.language.startsWith("zh");
const el = (s) => document.querySelector(s);
const selector = el("select"),
  dialog = el("dialog"),
  message = el("#message");
const first = location.pathname.includes("video") ? "orbit" : "serum";
const defaultSample = samples.find((item) => item.key === first);
const requested = new URL(location.href).searchParams.get("sample");
const sample =
  samples.find((item) => item.kind === defaultSample.kind && item.key === requested) ??
  defaultSample;
if (zh) {
  document.documentElement.lang = "zh-CN";
  el("#canvas").textContent = "设计";
  el("#flow").textContent = "视频";
  el("#reset").textContent = "重置";
  el("#install").textContent = "自部署 ↗";
  el("#note").textContent = "本机保存 · AI 生成已关闭";
  selector.setAttribute("aria-label", "示例项目");
}
for (const item of samples.filter((item) => item.kind === sample.kind))
  selector.add(new Option(zh ? item.zh : item.name, item.key, false, item.key === sample.key));
let switching = false;
async function openSample(key) {
  if (switching || sample.key === key) return;
  switching = true;
  selector.value = sample.key;
  const editor = frame.contentWindow;
  if (editor) {
    const deadline = Date.now() + 4000;
    if (sample.kind === "canvas")
      editor.dispatchEvent(
        new editor.CustomEvent("canvas:requestSave", { detail: { dirtyOnly: true } }),
      );
    while (!editor.dispatchEvent(new editor.Event("beforeunload", { cancelable: true }))) {
      if (Date.now() > deadline) {
        switching = false;
        ask(
          zh ? "仍有未保存的修改" : "Unsaved changes",
          zh
            ? "请先完成编辑并确认已保存，再切换示例。"
            : "Finish editing and check that your changes are saved before switching examples.",
        );
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  switching = false;
  location.assign(
    `${samples.find((s) => s.key === key).kind === "flow" ? "/video" : "/design"}?sample=${key}`,
  );
}
selector.onchange = () => openSample(selector.value);
for (const kind of ["canvas", "flow"]) {
  const tab = el(`#${kind}`);
  tab.setAttribute("aria-pressed", String(sample.kind === kind));
  tab.onclick = () => {
    if (kind !== sample.kind) openSample(samples.find((s) => s.kind === kind).key);
  };
}
function ask(title, body, reset = false) {
  if (dialog.open) return;
  el("dialog strong").textContent = title;
  el("dialog p").textContent = body;
  el("[value=cancel]").textContent = reset ? (zh ? "取消" : "Cancel") : zh ? "知道了" : "Got it";
  el("[value=reset]").textContent = zh ? "重置" : "Reset";
  el("[value=reset]").style.display = reset ? "" : "none";
  dialog.showModal();
}
const frame = document.createElement("iframe");
frame.title = sample.name;
frame.allow = "clipboard-read; clipboard-write; fullscreen";
function restricted() {
  ask(
    zh ? "仅限本地编辑" : "Local editing only",
    zh
      ? "请勿在示例中输入密钥。生成、账户和分享功能请在自部署版或 Berryon Cloud 中使用。"
      : "Keep API keys out of the demo. For AI generation, account settings or sharing, self-host or open Berryon Cloud.",
  );
}
function onAction(event) {
  if (event.type === "keydown" && !["Enter", " "].includes(event.key)) return;
  const target = event.target.closest?.("button,a,[role=menuitem]");
  if (!target) return;
  const label = (target.getAttribute("aria-label") || target.innerText || "").trim();
  const choose =
    /^(Back to projects|Back to videos|Switch canvas|返回项目列表|返回视频|切换画布)$/i.test(label);
  const leavesEditor =
    target.matches("a[href]:not([download])") &&
    !/^(blob:|data:|#)/.test(target.getAttribute("href"));
  if (
    !choose &&
    !leavesEditor &&
    !/^(BYOK.*|Settings|Open settings|前往设置|设置|Share|分享|API Keys|API 密钥)$/i.test(label)
  )
    return;
  event.preventDefault();
  event.stopImmediatePropagation();
  if (choose) {
    selector.focus();
    if (event.isTrusted && selector.showPicker)
      try {
        selector.showPicker();
      } catch {}
  } else restricted();
}
frame.addEventListener("load", () => {
  const editor = frame.contentWindow;
  for (const type of ["click", "auxclick", "keydown"])
    editor.addEventListener(type, onAction, true);
  editor.navigator.serviceWorker.addEventListener("message", ({ data }) => {
    if (data === "restricted") restricted();
  });
});
async function boot() {
  if (!navigator.serviceWorker) throw Error("Service worker unavailable");
  await navigator.serviceWorker.register("/demo-sw.js", { type: "module", updateViaCache: "none" });
  if (!navigator.serviceWorker.controller) {
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, 3000);
      navigator.serviceWorker.addEventListener(
        "controllerchange",
        () => {
          clearTimeout(timer);
          resolve();
        },
        { once: true },
      );
    });
  }
  if (!navigator.serviceWorker.controller) {
    if (sessionStorage.getItem("retry-worker")) throw Error("Service worker unavailable");
    sessionStorage.setItem("retry-worker", "1");
    location.reload();
    return;
  }
  sessionStorage.removeItem("retry-worker");
  const viewport = () => `?w=${innerWidth}&h=${innerHeight - el("header").offsetHeight}`;
  const res = await fetch(`/guest/open/${sample.key}${viewport()}`);
  if (!res.ok) throw Error("Could not open the example");
  const { id } = await res.json();
  frame.src = (sample.kind === "flow" ? "/flows/" : "/canvas/") + id;
  message.replaceWith(frame);
  el("#reset").onclick = () =>
    ask(
      zh ? "恢复示例？" : "Reset this example?",
      zh
        ? "仅恢复此示例。已导入的文件仍保留在此浏览器中。"
        : "Edits to this example will be removed. Imported files stay in this browser.",
      true,
    );
  dialog.onclose = async () => {
    if (dialog.returnValue !== "reset") return;
    dialog.returnValue = "";
    const reset = await fetch(`/guest/reset/${sample.key}${viewport()}&id=${id}`, {
      method: "POST",
    }).catch(() => null);
    if (reset?.ok) {
      frame.remove();
      location.reload();
    } else if (reset?.status === 409)
      ask(
        zh ? "此示例已在其他窗口重置" : "Example reset in another tab",
        zh ? "请刷新页面。" : "Reload to see the current version.",
      );
    else ask(zh ? "重置失败" : "Reset failed", zh ? "请重试。" : "Please try again.");
  };
}
boot().catch(() => {
  message.textContent = zh
    ? "无法打开示例，请允许浏览器本地存储后刷新。"
    : "Could not open the demo. Allow site storage and service workers, then reload.";
});
