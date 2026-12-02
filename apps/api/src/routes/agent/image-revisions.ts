import type { AgentContextInput } from "@repo/shared";

export type RevisionFormat = "square" | "portrait" | "landscape" | "unknown";
export type RevisionInput = {
  id: string;
  url: string;
  round: number;
  outputIndex: number;
  editBaseUrl?: string | null;
  referenceImages?: string[] | null;
  supersedes?: string[] | null;
  width?: number | null;
  height?: number | null;
  requestedAspect?: string | null;
};

export interface ImageRevision {
  round: number;
  outputIndex: number;
  format: RevisionFormat;
  alias: string;
  aspectRatio?: string;
  sourceRound?: number;
  head: boolean;
  family: string;
}

function imageFraming(item: RevisionInput) {
  let width = item.width;
  let height = item.height;
  if (!width || !height) {
    const [w, h] = (item.requestedAspect ?? "").split(":").map(Number);
    width = w;
    height = h;
  }
  if (!Number.isFinite(width) || !Number.isFinite(height) || !(width > 0 && height > 0))
    return { format: "unknown" as const };
  const ratio = width / height;
  let format: RevisionFormat = "square";
  if (ratio < 0.99) format = "portrait";
  if (ratio > 1.01) format = "landscape";
  let divisor = width;
  let remainder = height;
  while (remainder) [divisor, remainder] = [remainder, divisor % remainder];
  return { format, ratio, aspectRatio: `${width / divisor}:${height / divisor}` };
}

/** Input order is conversation round then task creation and output index. */
export function deriveImageRevisions(inputs: RevisionInput[], canvas: AgentContextInput) {
  const urlsByShape = new Map(canvas.shapes.map((shape) => [shape.id, shape.props?.assetUrl]));
  const revisions = new Map<string, ImageRevision>();
  const ratios = new Map<string, number>();
  for (const item of inputs) {
    // Older tasks have only shape provenance. A provider reference on its own can be a style sample.
    let parentUrl = item.editBaseUrl;
    if (!parentUrl && item.supersedes?.length === 1) {
      const shapeUrl = urlsByShape.get(item.supersedes[0]);
      const references = item.referenceImages ?? [];
      if (typeof shapeUrl === "string" && (!references.length || references.includes(shapeUrl)))
        parentUrl = shapeUrl;
      else if (references.length === 1) parentUrl = references[0];
    }
    const parent = parentUrl ? revisions.get(parentUrl) : undefined;
    const parentRatio = parentUrl && ratios.get(parentUrl);
    const { format, aspectRatio, ratio } = imageFraming(item);
    if (ratio) ratios.set(item.url, ratio);
    if (parent && parentRatio && ratio && Math.abs(ratio / parentRatio - 1) < 0.01)
      parent.head = false;
    revisions.set(item.url, {
      round: item.round,
      outputIndex: item.outputIndex,
      format,
      head: true,
      alias: `R${item.round} of ${format}`,
      ...(aspectRatio && { aspectRatio }),
      family: parent?.family ?? item.id,
      ...(parent && { sourceRound: parent.round }),
    });
  }
  return revisions;
}

const ordinals = [
  "first",
  "second",
  "third",
  "fourth",
  "fifth",
  "sixth",
  "seventh",
  "eighth",
  "ninth",
  "tenth",
];
function ordinal(word: string) {
  if (/^\d+$/.test(word)) return Number(word);
  const index = ordinals.indexOf(word.toLowerCase());
  if (index >= 0) return index + 1;
  const digits = "零一二三四五六七八九";
  if (word.includes("十")) {
    const [tens, units] = word.split("十");
    return (tens ? digits.indexOf(tens) : 1) * 10 + digits.indexOf(units || "零");
  }
  return digits.indexOf(word);
}

function revisionProperty(clause: string) {
  if (/position|placement|layout|位置|杯位|布局|排布/iu.test(clause)) return "position";
  if (/colou?r|palette|色|配色/iu.test(clause)) return "color";
  if (/style|风格/iu.test(clause)) return "style";
  if (/background|背景/iu.test(clause)) return "background";
}

/** Describe the slots after target correction, in the exact order sent to generation. */
export function revisionRoleGuidance(
  message: string,
  urls: string[],
  catalog: { url: string; revision?: ImageRevision }[],
  hasEditBase: boolean,
) {
  const mentions = revisionMentions(message);
  const rounds = new Map(catalog.map((ref) => [ref.url, ref.revision?.round]));
  const roles = urls.flatMap((url, i) => {
    if (hasEditBase && i === 0) return [];
    const mention = mentions.find((item) => item.supporting && item.round === rounds.get(url));
    return mention?.property
      ? [`Image ${i + 1}: use only as the ${mention.property} reference.`]
      : [];
  });
  if (!roles.length) return "";
  if (hasEditBase) roles.unshift("Image 1 is the edit base.");
  return `\n\n${roles.join(" ")}`;
}

const propertyWords =
  "position|placement|layout|colou?r(?: scheme)?|palette|style|background|位置|杯位|布局|排布|配色|色调|底色|颜色|风格|背景";
const fromProperty = new RegExp(
  `(${propertyWords})\\s+(?:reference\\s+)?from\\s+(?:the\\s+)?$`,
  "iu",
);
const borrowedProperty = new RegExp(
  `\\b(?:use|using|borrow|take|sample|copy)\\s+(?:(?:only|just|the)\\s+)*(${propertyWords})\\s+of\\s+(?:the\\s+)?$`,
  "iu",
);
const possessiveProperty = new RegExp(`^(?:的\\s*|['’]s\\s+)(${propertyWords})`, "iu");
const asProperty = new RegExp(
  `^\\s*(?:(?:(?:only|just)\\s+)?as\\s+(?:(?:an?|the)\\s+)?|作为|当作)(${propertyWords})`,
  "iu",
);

function supportingProperty(before: string, after: string) {
  const from = fromProperty.exec(before);
  if (
    from &&
    /\b(?:remove|erase|delete|strip|clear)\s+(?:(?:only|the|that|this)\s+)*$/iu.test(
      before.slice(0, from.index),
    )
  )
    return;
  const direct = from ?? borrowedProperty.exec(before) ?? asProperty.exec(after);
  if (direct) return revisionProperty(direct[1]);
  const possessive = possessiveProperty.exec(after);
  if (
    possessive &&
    (/(?:\b(?:use|using|borrow|take|sample|match|copy)(?:\s+(?:only|just))?|参考|借用?|借鉴|只用|沿用|还是)\s*$/iu.test(
      before,
    ) ||
      /^(?:的)(?:位置|杯位|配色|风格)(?:更?好|更合适)/u.test(after))
  )
    return revisionProperty(possessive[1]);
  const restore = /(?:只把|仅把)(.{1,16}?)(?:恢复成|恢复为|换回|改回)\s*$/u.exec(before);
  if (restore) return revisionProperty(restore[1]);
}

export function revisionMentions(message: string) {
  const pattern =
    /\b(?:r|round\s*|version\s*|draft\s*)(\d+)\b|\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\s+(?:draft|version|round|image)\b|第\s*([一二三四五六七八九十\d]+)\s*[稿版张轮]/giu;
  const matches = [...message.matchAll(pattern)];
  const boundary = /[.,;!?，。；！？\n]/u;
  return matches.map((match, i) => {
    const previous = matches[i - 1];
    const start = previous ? previous.index + previous[0].length : 0;
    const before = message.slice(start, match.index).split(boundary).at(-1) ?? "";
    const after = message
      .slice(match.index + match[0].length, matches[i + 1]?.index)
      .split(boundary)[0];
    const property = supportingProperty(before, after);
    return {
      round: ordinal(match[1] ?? match[2] ?? match[3]),
      supporting: Boolean(property),
      property,
    };
  });
}

function requestedFraming(message: string) {
  // A named output format in a reframe is not the source format.
  const clauses = message
    .split(/[.,;!?，。；！？\n]|\band\s+(?=keep|leave)\b/iu)
    .map((clause) => {
      const reframe =
        /\b(?:reframe|convert|resize|adapt|turn|make|crop|change|edit)\b(.*?)\s+(?:as|to|into)\s+/iu.exec(
          clause,
        );
      if (reframe) return clause.slice(0, reframe.index) + reframe[1];
      const makeIt = /\bmake (?:it|this|that)\s+/iu.exec(clause);
      if (makeIt) return clause.slice(0, makeIt.index);
      const from = /\b(?:new|another|additional)\b.+?\bfrom\s+(.+)/iu.exec(clause);
      if (from) return from[1];
      return clause.split(/(?:改|转|裁|调整)(?:成|为)/u)[0];
    })
    .filter(
      (clause) =>
        !/别动|不动|保留|留着|还要用|(?:另|再|还要)(?:排|做|出|一)|做一张|另做|\b(?:new|another|additional|keep|leave)\b/iu.test(
          clause,
        ),
    );
  const text = clauses.join(" ");
  const matches = (
    [
      ["square", /\bsquare\b|方[图稿版形]/iu],
      ["portrait", /\bportrait\b|竖[图稿版幅]/iu],
      ["landscape", /\b(?:landscape|banner)\b|横[幅图稿版]/iu],
    ] as const
  ).filter(([, pattern]) => pattern.test(text));
  const ratios = [...text.matchAll(/(\d+)\s*[:：]\s*(\d+)/gu)].map(
    (m) => Number(m[1]) / Number(m[2]),
  );
  return { formats: matches.map(([format]) => format), ratios };
}

export function hasRevisionSourceFraming(message: string) {
  const { formats, ratios } = requestedFraming(message);
  return formats.length > 0 || ratios.length > 0;
}

export function selectRevision<T extends { revision: ImageRevision; live: boolean }>(
  choices: T[],
  message: string,
) {
  const named = revisionMentions(message).filter((mention) => !mention.supporting);
  const { formats, ratios } = requestedFraming(message);
  if (formats.length > 1 || new Set(ratios).size > 1) return;
  const fits = (choice: T) => {
    if (formats.length && choice.revision.format !== formats[0]) return false;
    if (!ratios.length) return true;
    const [w, h] = (choice.revision.aspectRatio ?? "").split(":").map(Number);
    return Math.abs(w / h / ratios[0] - 1) < 0.01;
  };
  if (named.length) {
    let matches = choices.filter((choice) => named.some((m) => m.round === choice.revision.round));
    if (matches.length > 1) matches = matches.filter(fits);
    const output = /\b(?:output|option|variant)\s*#?\s*(\d+)\b/iu.exec(message);
    if (output)
      matches = matches.filter((choice) => choice.revision.outputIndex === Number(output[1]) - 1);
    return matches.length === 1 ? matches[0] : undefined;
  }
  const heads = choices.filter((choice) => choice.live && choice.revision.head && fits(choice));
  const latestRequested = /刚才|上一版|最新|\b(?:latest|most recent|last version)\b/iu.test(
    message,
  );
  if (!latestRequested && new Set(heads.map((choice) => choice.revision.family)).size !== 1) return;
  const latest = Math.max(...heads.map((choice) => choice.revision.round));
  const active = heads.filter((choice) => choice.revision.round === latest);
  return active.length === 1 ? active[0] : undefined;
}
