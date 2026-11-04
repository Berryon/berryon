import type { JSONContent } from "@tiptap/core";
import { Fragment, type Node as ProseMirrorNode, type Schema, Slice } from "@tiptap/pm/model";

export const NODE_FLOW_TEXT_LIMIT = 12_000;

export function readNodeFlowTextClipboard(
  clipboard: Pick<DataTransfer, "types" | "getData"> | null,
): string | null {
  if (!clipboard?.types.includes("text/plain")) return null;
  return clipboard.getData("text/plain");
}

/** The persisted string uses two LFs between paragraphs and one LF for a hard break. */
export function nodeFlowTextToDocument(text: string): JSONContent {
  return {
    type: "doc",
    content: text.split("\n\n").map((paragraph) => ({
      type: "paragraph",
      content: paragraph.split("\n").flatMap((line, index) => {
        const content: JSONContent[] = [];
        if (index) content.push({ type: "hardBreak" });
        if (line) content.push({ type: "text", text: line });
        return content;
      }),
    })),
  };
}

export function nodeFlowDocumentToText(document: ProseMirrorNode): string {
  const paragraphs: string[] = [];
  document.forEach((paragraph) => {
    let text = "";
    paragraph.forEach((child) => {
      if (child.isText) text += child.text;
      if (child.type.name === "hardBreak") text += "\n";
    });
    paragraphs.push(text);
  });
  return paragraphs.join("\n\n");
}

export function createNodeFlowTextPaste(schema: Schema, text: string): Slice {
  const paragraphs = text
    .replace(/\r\n?/g, "\n")
    .split("\n\n")
    .map((paragraph) => {
      const line = paragraph.replace(/\n/g, " ");
      return schema.nodes.paragraph.create(null, line ? schema.text(line) : undefined);
    });
  return new Slice(Fragment.from(paragraphs), 1, 1);
}
