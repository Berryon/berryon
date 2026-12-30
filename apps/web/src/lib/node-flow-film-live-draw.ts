import { loadCdnImage } from "./cdn-image";
import { FILM_FLOAT_SECONDS, type FilmLiveItem, type FilmLiveTrack } from "./node-flow-film-live";

const FONT = '"PingFang SC", "Noto Sans SC", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
const DESIGN_WIDTH = 720;
const VISIBLE_MESSAGES = 5;
const MESSAGE_WIDTH = 560;
const GIFT_SECONDS = 2.4;
const FLOAT_COLORS = ["#ffffff", "#ffffff", "#ffe08a", "#8fe3ff", "#ffffff", "#ffb3cf"];

type Context = CanvasRenderingContext2D;

function hash(text: string): number {
  let value = 0;
  for (const char of text) value = (value * 31 + char.codePointAt(0)!) % 100_003;
  return value;
}

function pill(ctx: Context, x: number, y: number, width: number, height: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, height / 2);
  ctx.fill();
}

function fit(ctx: Context, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text;
  const chars = [...text];
  while (chars.length > 1 && ctx.measureText(`${chars.join("")}…`).width > width) chars.pop();
  return `${chars.join("")}…`;
}

export function drawFilmLive(
  ctx: Context,
  track: FilmLiveTrack,
  seconds: number,
  width: number,
  height: number,
  avatar: HTMLImageElement | null,
): void {
  const unit = Math.min(width, height) / DESIGN_WIDTH;
  const right = width / unit;
  const bottom = height / unit;
  ctx.save();
  ctx.scale(unit, unit);
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  const shade = ctx.createLinearGradient(0, bottom * 0.55, 0, bottom);
  shade.addColorStop(0, "rgba(0,0,0,0)");
  shade.addColorStop(1, "rgba(0,0,0,0.55)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, bottom * 0.55, right, bottom * 0.45);
  drawFloats(ctx, track.items, seconds, right);
  drawHost(ctx, track, right, avatar);
  drawGift(ctx, track.items, seconds, bottom);
  drawChat(ctx, track.items, seconds, bottom);
  ctx.restore();
}

function drawHost(
  ctx: Context,
  track: FilmLiveTrack,
  right: number,
  avatar: HTMLImageElement | null,
) {
  const { host, note, viewers } = track;
  ctx.font = `600 23px ${FONT}`;
  const name = fit(ctx, host, 230);
  const nameWidth = ctx.measureText(name).width;
  ctx.font = `400 17px ${FONT}`;
  const line = fit(ctx, note, 230);
  const textWidth = Math.max(nameWidth, ctx.measureText(line).width);
  pill(ctx, 20, 26, textWidth + 96, 66, "rgba(0,0,0,0.4)");
  ctx.save();
  ctx.beginPath();
  ctx.arc(53, 59, 26, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = "#6b6f7a";
  ctx.fillRect(27, 33, 52, 52);
  if (avatar?.naturalWidth) {
    const side = Math.min(avatar.naturalWidth * 0.55, avatar.naturalHeight * 0.55);
    const top = avatar.naturalHeight * 0.43 - side / 2;
    ctx.drawImage(avatar, (avatar.naturalWidth - side) / 2, top, side, side, 27, 33, 52, 52);
  } else {
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.font = `600 26px ${FONT}`;
    ctx.fillText([...host][0] ?? "", 53, 60);
  }
  ctx.restore();
  ctx.fillStyle = "#fff";
  ctx.font = `600 23px ${FONT}`;
  ctx.fillText(name, 91, line ? 48 : 59);
  if (line) {
    ctx.globalAlpha = 0.8;
    ctx.font = `400 17px ${FONT}`;
    ctx.fillText(line, 91, 73);
    ctx.globalAlpha = 1;
  }
  if (!viewers) return;
  ctx.font = `500 21px ${FONT}`;
  const wide = ctx.measureText(viewers).width + 54;
  pill(ctx, right - 20 - wide, 40, wide, 38, "rgba(0,0,0,0.4)");
  ctx.fillStyle = "#ff3b5c";
  ctx.beginPath();
  ctx.arc(right - wide, 59, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.fillText(viewers, right - wide + 16, 60);
}

function drawFloats(ctx: Context, items: readonly FilmLiveItem[], seconds: number, right: number) {
  ctx.font = `600 29px ${FONT}`;
  ctx.lineJoin = "round";
  ctx.lineWidth = 5;
  ctx.strokeStyle = "rgba(0,0,0,0.6)";
  for (const item of items) {
    const progress = (seconds - item.time) / FILM_FLOAT_SECONDS;
    if (item.kind !== "float" || progress < 0 || progress > 1) continue;
    const x = right - (right + ctx.measureText(item.text).width) * progress;
    const y = 142 + item.lane * 46;
    ctx.strokeText(item.text, x, y);
    ctx.fillStyle = FLOAT_COLORS[hash(item.text) % FLOAT_COLORS.length]!;
    ctx.fillText(item.text, x, y);
  }
}

function drawGift(ctx: Context, items: readonly FilmLiveItem[], seconds: number, bottom: number) {
  const gift = items.findLast(
    ({ kind, time }) => kind === "gift" && time <= seconds && seconds < time + GIFT_SECONDS,
  );
  if (!gift) return;
  const age = seconds - gift.time;
  const slide = Math.min(1, age / 0.18);
  const y = bottom * 0.45;
  ctx.save();
  ctx.globalAlpha = Math.min(slide, (GIFT_SECONDS - age) / 0.25);
  ctx.translate(-40 * (1 - slide), 0);
  ctx.font = `600 24px ${FONT}`;
  const name = fit(ctx, gift.name ?? "", 200);
  const text = fit(ctx, gift.text, 200);
  const wide = Math.max(ctx.measureText(name).width, ctx.measureText(text).width);
  const back = ctx.createLinearGradient(20, 0, wide + 270, 0);
  back.addColorStop(0, "rgba(214,64,110,0.88)");
  back.addColorStop(1, "rgba(214,64,110,0)");
  ctx.fillStyle = back;
  ctx.beginPath();
  ctx.roundRect(20, y, wide + 250, 78, 39);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.fillText(name, 44, y + 25);
  ctx.globalAlpha *= 0.9;
  ctx.font = `400 21px ${FONT}`;
  ctx.fillText(text, 44, y + 55);
  ctx.font = `400 46px ${FONT}`;
  ctx.fillText(gift.icon ?? "🎁", wide + 60, y + 41);
  const count = Math.max(1, Math.round((gift.count ?? 1) * Math.min(1, age / 1.1)));
  ctx.font = `italic 800 40px ${FONT}`;
  ctx.fillStyle = "#ffe08a";
  ctx.fillText(`×${count}`, wide + 124, y + 41);
  ctx.restore();
}

function wrapMessage(ctx: Context, text: string, first: number, width: number): string[] {
  if (ctx.measureText(text).width <= first) return [text];
  const parts = text.match(/[\p{L}\p{N}\p{M}'’-]+[^\p{L}\p{N}]*|[^\p{L}\p{N}]+/gu) ?? [text];
  const units = parts.flatMap((part) =>
    ctx.measureText(part).width > first / 2 ? [...part] : [part],
  );
  let head = "";
  let used = 0;
  while (used < units.length && ctx.measureText((head + units[used]).trimEnd()).width <= first) {
    head += units[used];
    used += 1;
  }
  return [head.trimEnd(), fit(ctx, units.slice(used).join(""), width)];
}

function drawChat(ctx: Context, items: readonly FilmLiveItem[], seconds: number, bottom: number) {
  const shown = items
    .filter(({ kind, time }) => (kind === "chat" || kind === "join") && time <= seconds)
    .slice(-VISIBLE_MESSAGES);
  let y = bottom - 34;
  for (const item of shown.reverse()) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, (seconds - item.time) / 0.2);
    ctx.font = `600 25px ${FONT}`;
    const joined = item.kind === "join";
    const name = !joined && item.name ? `${fit(ctx, item.name, 210)}: ` : "";
    const nameWidth = ctx.measureText(name).width;
    ctx.font = `400 25px ${FONT}`;
    const words = joined ? [item.name, item.text].filter(Boolean).join(" ") : item.text;
    const lines = wrapMessage(ctx, words, MESSAGE_WIDTH - nameWidth, MESSAGE_WIDTH);
    const height = 14 + lines.length * 34;
    y -= height;
    const widths = lines.map((line, n) => ctx.measureText(line).width + (n ? 0 : nameWidth));
    ctx.fillStyle = joined ? "rgba(230,150,40,0.55)" : "rgba(0,0,0,0.44)";
    ctx.beginPath();
    ctx.roundRect(20, y, Math.max(...widths) + 34, height, 22);
    ctx.fill();
    ctx.fillStyle = "#fff";
    for (const [n, line] of lines.entries())
      ctx.fillText(line, 37 + (n ? 0 : nameWidth), y + 25 + n * 34);
    ctx.font = `600 25px ${FONT}`;
    ctx.fillStyle = `hsl(${hash(item.name ?? "") % 360} 85% 76%)`;
    ctx.fillText(name, 37, y + 25);
    ctx.restore();
    y -= 9;
  }
}

export function loadFilmAvatar(url: string | null): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const image = loadCdnImage(url);
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
  });
}
