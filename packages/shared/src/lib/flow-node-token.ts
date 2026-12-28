const TOKEN = /@\[([^\]\n]{0,120})\]\(node:([^)\s]{1,384})\)/g;

export type FlowMessagePart =
  | { type: "text"; text: string }
  | { type: "node"; id: string; title: string };

export function flowNodeToken(id: string, title: string): string {
  const label = title
    .replace(/[[\]\s]+/g, " ")
    .trim()
    .slice(0, 120);
  return `@[${label}](node:${encodeURIComponent(id).replaceAll("(", "%28").replaceAll(")", "%29")})`;
}

export function parseFlowMessage(message: string): FlowMessagePart[] {
  const parts: FlowMessagePart[] = [];
  let end = 0;
  for (const match of message.matchAll(TOKEN)) {
    let id: string;
    try {
      id = decodeURIComponent(match[2]);
    } catch {
      continue;
    }
    if (match.index > end) parts.push({ type: "text", text: message.slice(end, match.index) });
    parts.push({ type: "node", id, title: match[1] });
    end = match.index + match[0].length;
  }
  if (end < message.length) parts.push({ type: "text", text: message.slice(end) });
  return parts;
}

export function replaceFlowNodeTokens(
  message: string,
  replace: (node: { id: string; title: string }) => string,
): string {
  return parseFlowMessage(message)
    .map((part) => (part.type === "text" ? part.text : replace(part)))
    .join("");
}
