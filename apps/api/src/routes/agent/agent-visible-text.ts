export interface AgentVisibleTextBoundary {
  internalShapeIds?: Iterable<string>;
  internalPositions?: Iterable<{ x: number; y: number; w?: number; h?: number }>;
  allowExactCoordinates?: boolean;
  allowExactDimensions?: boolean;
  suppressUnrequestedAlignmentClaims?: boolean;
  verifiedCompletionText?: string;
}

const INTERNAL_AXIS_COORDINATE =
  /(?:\b[xXyY]\s*(?:=|≈|~|:)?\s*-?\d+(?:\.\d+)?(?:\s*[-–—~至到]\s*-?\d+(?:\.\d+)?)?|≈\s*[xXyY]\s*-?\d+(?:\.\d+)?)/g;
const INTERNAL_AXIS_COORDINATE_TEST =
  /(?:\b[xXyY]\s*(?:=|≈|~|:)?\s*-?\d+(?:\.\d+)?(?:\s*[-–—~至到]\s*-?\d+(?:\.\d+)?)?|≈\s*[xXyY]\s*-?\d+(?:\.\d+)?)/;
const INTERNAL_VIEWPORT_METRIC =
  /(?:(?:视口|可视区|屏幕|viewport|screen)[^，,；;。.!！?？\r\n]{0,20}\d+(?:\.\d+)?(?:\s*px)?|\d+(?:\.\d+)?\s*px[^，,；;。.!！?？\r\n]{0,20}(?:超出|底部|顶部|左侧|右侧|outside|viewport|screen))/i;
const INTERNAL_SPATIAL_PIXEL_METRIC =
  /(?:\d+(?:\.\d+)?\s*(?:px)?[^，,；;。.!！?？\r\n]{0,16}(?:间距|間距|间隔|間隔|距离|距離|空隙|空白(?:带)?|gap|margin|padding)|(?:间距|間距|间隔|間隔|距离|距離|空隙|空白(?:带)?|gap|margin|padding)[^，,；;。.!！?？\r\n]{0,16}\d+(?:\.\d+)?\s*(?:px)?)/i;
const INTERNAL_MOVE_DISTANCE =
  /(?:上移|下移|左移|右移|移动|移動|挪动|挪動|\bmove\b)[^，,；;。.!！?？\r\n]{0,16}\d+(?:\.\d+)?(?:\s*[-–—~至到]\s*\d+(?:\.\d+)?)?\s*(?:px|像素)/i;
const INTERNAL_SPATIAL_COORDINATE_METRIC =
  /(?:(?:横向|纵向)(?:范围)?|(?:中线|中心)(?:点)?)(?:约|大约)?\s*(?:在|为|是|[:：=])[^，,；;。.!！?？\r\n]{0,12}-?\d+(?:\.\d+)?(?:\s*[-–—~至到]\s*-?\d+(?:\.\d+)?)?|-?\d+(?:\.\d+)?\s*[-–—~至到]\s*-?\d+(?:\.\d+)?(?:\s*之间的?)?\s*(?:px|像素)(?:范围)?|\b(?:horizontal|vertical)\s+(?:range|bounds?)\b[^,;.!?\r\n]{0,12}-?\d+(?:\.\d+)?|\bcent(?:er|re)(?:line)?\b\s*(?:is|at|=|:)\s*-?\d+(?:\.\d+)?/i;
const CANVAS_ALIGNMENT_LANGUAGE =
  /(?:对齐|對齊|居中|置中|正中|\balign(?:ed|ment|s|ing)?\b|\bcent(?:er|re)(?:ed|ing)?\b)/i;
const CLAUSE_DELIMITER = /([，,；;。.!！?？]|——|—)/;

export function requestsExactCanvasCoordinates(text: string): boolean {
  if (
    /(?:不要|不需(?:要)?|别|勿)\s*(?:告诉|顯示|显示|提供|给出|列出)?我?\s*(?:任何|内部|精确|具体)?\s*(?:坐标|座標)|\b(?:do not|don't|without)\b\s*(?:show|include|give|provide|list)?\s*(?:exact|internal)?\s*\bcoordinates?\b/i.test(
      text,
    )
  ) {
    return false;
  }
  return /(?:坐标|座標|\bcoordinates?\b|\bx\s*(?:[,，/]|and|与)\s*y\b|(?:上移|下移|左移|右移|移动|移動|挪动|挪動).{0,12}(?:多少|几|幾|距离|距離|\d+\s*(?:px|像素))|\b(?:how far|move by)\b)/i.test(
    text,
  );
}

export function requestsExactCanvasDimensions(text: string): boolean {
  return /(?:尺寸|大小|宽高|寬高|宽度|寬度|高度|间距|間距|间隔|間隔|距离|距離).{0,16}(?:多少|是什么|是什麼|告诉|告訴|给出|給出|列出|设为|設為|\d+\s*(?:[×xX*]\s*\d+|px|像素)?)|\b(?:show|give|list|what(?:'s| is)?|set|change)\b.{0,20}\b(?:dimensions?|size|width|height|gap|spacing)\b/i.test(
    text,
  );
}

export function requestsCanvasAlignment(text: string): boolean {
  return CANVAS_ALIGNMENT_LANGUAGE.test(text);
}

export function stripKnownCanvasMetadata(text: string, boundary: AgentVisibleTextBoundary): string {
  let sanitized = text
    .replace(/脚本卡(?:片)?/g, "文字卡片")
    .replace(/脚本\s*[/／]\s*定义卡/g, "文字定义卡")
    .replace(/\bsupersededByShapeId\b/gi, "")
    .replace(/\bsuperseded\b/gi, "已被替代")
    .replace(/\bshape\s*:\s*/gi, "");
  const ids = new Set<string>();
  for (const shapeId of boundary.internalShapeIds ?? []) {
    if (!shapeId) continue;
    const abbreviated = abbreviatedShapeIdPattern(shapeId, "g");
    if (abbreviated) sanitized = sanitized.replace(abbreviated, "该元素");
    ids.add(shapeId);
    ids.add(shapeId.replace(/^shape:/, ""));
  }
  for (const shapeId of [...ids].sort((left, right) => right.length - left.length)) {
    sanitized = sanitized.replaceAll(`\`${shapeId}\``, "该元素").replaceAll(shapeId, "该元素");
  }
  sanitized = sanitized.replace(
    /[（(]\s*(?:script|image|video|note|text|脚本|图像?|视频|便签|文本)(?:\s*[,，]\s*该元素)?\s*[）)]/gi,
    "",
  );
  if (boundary.suppressUnrequestedAlignmentClaims) {
    sanitized = sanitized
      .replace(/(?:整体)?\s*(?:居中|置中)\s*(?=在)/g, "")
      .replace(/\b(?:centered|centred)\s+(?=(?:at|on|above|below|to)\b)/gi, "");
  }
  if (!boundary.allowExactDimensions) {
    sanitized = sanitized
      .replace(
        /(?:约|大约|大概)?\s*\d+(?:\.\d+)?(?:\s*[-–—~至到]\s*\d+(?:\.\d+)?)?\s*(?:px|像素)\s*的?\s*(?:空隙|空白带)/gi,
        "空隙偏大",
      )
      .replace(
        /(?:空了|空出|留了|留出|留白)(?:约|大约|大概)?\s*\d+(?:\.\d+)?(?:\s*[-–—~至到]\s*\d+(?:\.\d+)?)?\s*(?:px|像素)\s*/gi,
        "空隙偏大",
      )
      .replace(
        /((?:上移|下移|左移|右移|移动|移動|挪动|挪動))(?:约|大约|大概)?\s*\d+(?:\.\d+)?(?:\s*[-–—~至到]\s*\d+(?:\.\d+)?)?\s*(?:px|像素)\s*/gi,
        "$1一些",
      )
      .replace(
        /((?:向)?(?:左|右|上|下)偏(?:了|移)?)(?:约|大约|大概)?\s*\d+(?:\.\d+)?(?:\s*[-–—~至到]\s*\d+(?:\.\d+)?)?\s*(?:px|像素)\s*/gi,
        "$1一些",
      );
    for (const shape of boundary.internalPositions ?? []) {
      if (!Number.isFinite(shape.w) || !Number.isFinite(shape.h)) continue;
      const w = escapeRegex(String(shape.w));
      const h = escapeRegex(String(shape.h));
      const dimensions = `${w}\\s*[×xX*]\\s*${h}`;
      sanitized = sanitized
        .replace(
          new RegExp(
            `(?:约|大约|大概)?\\s*(?:${w}|${h})\\s*(?:px|像素)\\s*的?\\s*(?=[^，,；;。.!！?？\\r\\n]{0,8}(?:图|图片|图像))`,
            "gi",
          ),
          "",
        )
        .replace(
          new RegExp(
            `(^|\\n)(\\s*[-*]?\\s*)${dimensions}\\s*(?=(?:方形|正方形|横版|橫版|竖版|豎版|square|landscape|portrait))`,
            "gi",
          ),
          "$1$2",
        )
        .replace(
          new RegExp(
            `[（(]\\s*(?:(?:宽度?|寬度?|\\bw\\b)\\s*${w}|(?:高度?|\\bh\\b)\\s*${h})\\s*[）)]`,
            "gi",
          ),
          "",
        );
      if (shape.w === shape.h) {
        sanitized = sanitized
          .replace(new RegExp(`(?:方形|正方形)\\s*${w}\\s*(?:px|像素)`, "gi"), "方形")
          .replace(new RegExp(`${w}\\s*(?:px|像素)\\s*(?:方形|正方形)`, "gi"), "方形");
      }
    }
  }
  if (!boundary.allowExactCoordinates) {
    sanitized = sanitized
      .replace(
        /((?:文字说明|文字块|文本卡片|说明卡|产品图|包装图|图片|图形|元素|该元素))已?从\s*[xXyY]\s*(?:=|≈|~|:)\s*-?\d+(?:\.\d+)?\s*(上移|下移|左移|右移|移动|挪动)到\s*[xXyY]\s*(?:=|≈|~|:)\s*-?\d+(?:\.\d+)?/g,
        "$1已$2",
      )
      .replace(/[（(]\s*[xXyY]\s*(?:=|≈|~|:)\s*-?\d+(?:\.\d+)?\s*[）)]/g, "")
      .replace(
        /([（(])\s*(?:[xXyY]\s*(?:=|≈|~|:)\s*-?\d+(?:\.\d+)?|≈\s*[xXyY]\s*-?\d+(?:\.\d+)?)\s*[,，]\s*/g,
        "$1",
      )
      .replace(
        /(?:\b[xXyY]\s*(?:=|≈|~|:)\s*-?\d+(?:\.\d+)?|≈\s*[xXyY]\s*-?\d+(?:\.\d+)?)\s*(?=的)/g,
        "",
      )
      .replace(/([（(])\s*[,，]\s*/g, "$1")
      .replace(/[,，]\s*([）)])/g, "$1");
    for (const position of boundary.internalPositions ?? []) {
      if (!Number.isFinite(position.x) || !Number.isFinite(position.y)) continue;
      const x = escapeRegex(String(position.x));
      const y = escapeRegex(String(position.y));
      sanitized = sanitized.replace(new RegExp(`${x}\\s*[,，]\\s*${y}`, "g"), "");
      sanitized = sanitized.replace(
        new RegExp(`([（(][^（）()\\r\\n]{1,24})[，,]\\s*${x}\\s*[,，]\\s*${y}(\\s*[）)])`, "g"),
        "$1$2",
      );
      sanitized = sanitized.replace(new RegExp(`[（(]\\s*${x}\\s*[,，]\\s*${y}\\s*[）)]`, "g"), "");
    }
  }
  sanitized = stripUnsafeCanvasMetadataClauses(sanitized, boundary);
  return sanitized
    .replace(/(从|在|位于)\s+的(?=[\u3400-\u9fff])/g, "$1")
    .replace(/位置约[ \t]*[，,][ \t]*/g, "")
    .replace(/[,，]\s*([）)])/g, "$1")
    .replace(/[（(]\s*[）)]/g, "")
    .replace(/位于[ \t]*[，,][ \t]*/g, "")
    .replace(/(?:[，,][ \t]*)?位于[ \t]*[。.!]/g, "。")
    .replace(/尺寸约\s*(?=\r?$)/gm, "")
    .replace(/^[ \t]*[-*]?\s*位于\s*$/gm, "")
    .replace(/^[ \t]*[-*]\s*$/gm, "")
    .replace(/[ \t]+([,，。.!！?？])/g, "$1")
    .replace(/[，,]\s*([。.!！?？])/g, "$1")
    .replace(/[，,；;:：—-]+\s*$/gm, "")
    .replace(
      /[（(]\s*(?:script|image|video|note|text|脚本|图像?|视频|便签|文本|文字)\s*(?=$)/gim,
      "",
    )
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function containsKnownCanvasMetadata(
  text: string,
  boundary: AgentVisibleTextBoundary,
): boolean {
  for (const shapeId of boundary.internalShapeIds ?? []) {
    const abbreviated = abbreviatedShapeIdPattern(shapeId);
    if (
      shapeId &&
      (text.includes(shapeId) ||
        text.includes(shapeId.replace(/^shape:/, "")) ||
        abbreviated?.test(text))
    ) {
      return true;
    }
  }
  if (!boundary.allowExactCoordinates) {
    INTERNAL_AXIS_COORDINATE.lastIndex = 0;
    if (INTERNAL_AXIS_COORDINATE.test(text)) return true;
    if (INTERNAL_SPATIAL_COORDINATE_METRIC.test(text)) return true;
    for (const position of boundary.internalPositions ?? []) {
      if (!Number.isFinite(position.x) || !Number.isFinite(position.y)) continue;
      const x = escapeRegex(String(position.x));
      const y = escapeRegex(String(position.y));
      if (new RegExp(`${x}\\s*[,，]\\s*${y}`).test(text)) return true;
    }
  }
  if (!boundary.allowExactDimensions) {
    for (const position of boundary.internalPositions ?? []) {
      if (!Number.isFinite(position.w) || !Number.isFinite(position.h)) continue;
      if (knownDimensionPattern(position).test(text)) return true;
    }
  }
  return false;
}

function stripUnsafeCanvasMetadataClauses(
  text: string,
  boundary: AgentVisibleTextBoundary,
): string {
  return text
    .split(/\r?\n/)
    .map((line) => {
      const parts = line.split(CLAUSE_DELIMITER);
      let visible = "";
      for (let index = 0; index < parts.length; index += 2) {
        const clause = parts[index] ?? "";
        const delimiter = parts[index + 1] ?? "";
        if (containsBlockedCanvasMetadata(clause, boundary)) continue;
        visible += clause + delimiter;
      }
      return visible;
    })
    .filter((line) => line.trim() && !/^\s*[-*]\s*$/.test(line))
    .join("\n");
}

function containsBlockedCanvasMetadata(
  clause: string,
  boundary: AgentVisibleTextBoundary,
): boolean {
  if (boundary.suppressUnrequestedAlignmentClaims && CANVAS_ALIGNMENT_LANGUAGE.test(clause)) {
    return true;
  }
  if (!boundary.allowExactCoordinates) {
    if (INTERNAL_AXIS_COORDINATE_TEST.test(clause)) return true;
    if (INTERNAL_SPATIAL_COORDINATE_METRIC.test(clause)) return true;
    for (const position of boundary.internalPositions ?? []) {
      if (!Number.isFinite(position.x) || !Number.isFinite(position.y)) continue;
      const x = escapeRegex(String(position.x));
      const y = escapeRegex(String(position.y));
      if (new RegExp(`${x}\\s*[,，]\\s*${y}`).test(clause)) return true;
    }
  }
  if (!boundary.allowExactDimensions) {
    if (INTERNAL_VIEWPORT_METRIC.test(clause) || INTERNAL_SPATIAL_PIXEL_METRIC.test(clause)) {
      return true;
    }
    if (INTERNAL_MOVE_DISTANCE.test(clause)) return true;
    for (const position of boundary.internalPositions ?? []) {
      if (!Number.isFinite(position.w) || !Number.isFinite(position.h)) continue;
      if (knownDimensionPattern(position).test(clause)) return true;
    }
  }
  return false;
}

function knownDimensionPattern(position: { w?: number; h?: number }): RegExp {
  const w = escapeRegex(String(position.w));
  const h = escapeRegex(String(position.h));
  return new RegExp(
    `(?:${w}\\s*[×xX*]\\s*${h}|(?:宽度?|寬度?|\\bw\\b)\\s*(?:为|是|只有|约|約|大约|大約)?\\s*${w}|${w}\\s*(?:px\\s*)?(?:宽|寬|\\bwidth\\b)|(?:高度?|\\bh\\b)\\s*(?:为|是|只有|约|約|大约|大約)?\\s*${h}|${h}\\s*(?:px\\s*)?(?:高|\\bheight\\b)|(?:图|图片|图像|卡片|元素|形状|images?|cards?|shapes?).{0,8}(?:各|均为|都是|each)?\\s*(?:${w}|${h})(?:\\s*(?:px|像素))?)`,
    "i",
  );
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function abbreviatedShapeIdPattern(shapeId: string, flags = ""): RegExp | null {
  const bare = shapeId.replace(/^shape:/, "");
  if (bare.length < 8) return null;
  const prefixes = Array.from({ length: Math.min(12, bare.length) - 3 }, (_, index) =>
    bare.slice(0, index + 4),
  )
    .sort((left, right) => right.length - left.length)
    .map(escapeRegex);
  return new RegExp(`\\b(?:${prefixes.join("|")})(?:\\.{3}|…)(?=[\\s\`，,。.!！?？]|$)`, flags);
}
