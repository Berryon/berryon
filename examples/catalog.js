export const samples = [
  { key: "serum", name: "Sola · Skincare", zh: "Sola 护肤海报", kind: "canvas" },
  { key: "coffee", name: "Marea · Coffee", zh: "Marea 咖啡海报", kind: "canvas" },
  { key: "orbit", name: "Orbit · Short film", zh: "轨道 · 太空短片", kind: "flow" },
  { key: "campaign", name: "Sola · Product film", zh: "Sola 产品广告", kind: "flow" },
];
export async function readSample(key, width = 1440, height = 850) {
  const response = await fetch(`/examples/projects/${key}.json`);
  if (!response.ok) throw Error("Sample unavailable");
  const doc = JSON.parse(
    (await response.text()).replaceAll("https://example.invalid/", `${location.origin}/`),
  );
  return fitSample(doc, width, height);
}
export function fitSample(doc, width, height) {
  if (doc.session?.pageStates?.[0]) {
    const panel = width >= 768 ? 400 : 0;
    const available = width - panel;
    const z = Math.max(0.1, Math.min((available - 72) / 1600, (height - 170) / 1000, 1));
    doc.session.pageStates[0].camera = {
      x: (panel + available / 2) / z - 800,
      y: height / 2 / z - 500,
      z,
    };
  }
  if (doc.format === "berryon-node-flow" && width >= 1024) doc.viewportInitialized = false;
  if (doc.format === "berryon-node-flow" && width < 1024) {
    const zoom = Math.max(0.15, Math.min((width - 99) / 1290, (height - 205) / 620, 1));
    doc.viewportInitialized = true;
    doc.viewport = { x: 75 + (width - 99 - 1290 * zoom) / 2, y: height / 2 - 310 * zoom, zoom };
  }
  return doc;
}
