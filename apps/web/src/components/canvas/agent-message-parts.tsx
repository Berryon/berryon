import { memo, type ReactNode, useMemo } from "react";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import type { ChatMessage } from "@/stores/use-agent-store";
import { AgentMessageModeLabel } from "./agent-message-mode-label";

const REMARK_PLUGINS = [remarkGfm];

const BASE_MARKDOWN_COMPONENTS: Components = {
  p: ({ children }) => <p className="mb-2 last:mb-0 wrap-break-word">{children}</p>,
  strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
  ul: ({ children }) => <ul className="mb-2 list-disc pl-4 last:mb-0">{children}</ul>,
  ol: ({ children }) => <ol className="mb-2 list-decimal pl-4 last:mb-0">{children}</ol>,
  li: ({ children }) => <li className="mb-0.5">{children}</li>,
  code: ({ children }) => (
    <code className="rounded bg-background/60 px-1 py-0.5 text-xs">{children}</code>
  ),
  pre: ({ children }) => (
    <pre className="my-2 overflow-x-auto rounded-[10px] bg-background/60 p-2 text-xs">
      {children}
    </pre>
  ),
  table: ({ children }) => (
    <div className="my-2 overflow-x-auto">
      <table className="w-full border-collapse text-xs">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="border-b border-border">{children}</thead>,
  th: ({ children }) => (
    <th className="px-2 py-1 text-left font-semibold text-muted-foreground">{children}</th>
  ),
  td: ({ children }) => <td className="border-t border-border/50 px-2 py-1">{children}</td>,
  del: ({ children }) => <del className="text-muted-foreground line-through">{children}</del>,
  input: ({ checked, ...props }) => (
    <input type="checkbox" checked={checked} disabled className="mr-1.5 align-middle" {...props} />
  ),
  a: ({ href, children }) => (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="underline underline-offset-2 hover:text-foreground/80"
    >
      {children}
    </a>
  ),
};

const WEB_MARKDOWN_COMPONENTS: Components = {
  ...BASE_MARKDOWN_COMPONENTS,
  img: ({ alt }: { alt?: string }) => <span>{alt}</span>,
};

const REFERENCE_DEF_RE = /^\s*\[[^\]]+\]:/m;
const FENCE_LINE_RE = /^\s{0,3}(`{3,}|~{3,})/;
const LIST_ITEM_RE = /^\s{0,3}(?:[-*+]|\d{1,9}[.)])(?:\s+|$)/;
const BLOCKQUOTE_RE = /^\s{0,3}>/;
const INDENTED_CONTINUATION_RE = /^[ \t]+\S/;

function splitMarkdownBlocks(content: string): string[] {
  if (!content.includes("\n\n") || REFERENCE_DEF_RE.test(content)) {
    return [content];
  }
  const lines = content.split("\n");
  const blocks: string[] = [];
  let current: string[] = [];
  let currentHasList = false;
  let currentEndsWithQuote = false;
  let fenceChar: string | null = null;
  let fenceLen = 0;

  const flush = () => {
    if (current.length > 0) {
      const joined = current.join("\n").trim();
      if (joined.length > 0) {
        blocks.push(joined);
      }
      current = [];
      currentHasList = false;
      currentEndsWithQuote = false;
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fenceMatch = FENCE_LINE_RE.exec(line);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      if (!fenceChar) {
        fenceChar = marker[0];
        fenceLen = marker.length;
      } else if (marker[0] === fenceChar && marker.length >= fenceLen) {
        fenceChar = null;
        fenceLen = 0;
      }
      current.push(line);
      continue;
    }

    if (!fenceChar && line.trim().length === 0) {
      let nextIdx = i + 1;
      while (nextIdx < lines.length && lines[nextIdx].trim().length === 0) {
        nextIdx++;
      }
      const nextLine = nextIdx < lines.length ? lines[nextIdx] : null;
      const keepTogether =
        nextLine !== null &&
        (INDENTED_CONTINUATION_RE.test(nextLine) ||
          (currentHasList && LIST_ITEM_RE.test(nextLine)) ||
          (currentEndsWithQuote && BLOCKQUOTE_RE.test(nextLine)));

      if (keepTogether) {
        current.push(line);
      } else {
        flush();
      }
      continue;
    }

    if (!fenceChar) {
      if (LIST_ITEM_RE.test(line)) currentHasList = true;
      currentEndsWithQuote = BLOCKQUOTE_RE.test(line);
    }
    current.push(line);
  }
  flush();

  return blocks.length > 0 ? blocks : [content];
}

const MarkdownBlock = memo(function MarkdownBlock({
  content,
  stripImages,
}: {
  content: string;
  stripImages: boolean;
}) {
  return (
    <Markdown
      remarkPlugins={REMARK_PLUGINS}
      components={stripImages ? WEB_MARKDOWN_COMPONENTS : BASE_MARKDOWN_COMPONENTS}
    >
      {content}
    </Markdown>
  );
});

const StreamingMarkdown = memo(function StreamingMarkdown({
  content,
  stripImages,
}: {
  content: string;
  stripImages: boolean;
}) {
  const blocks = useMemo(
    () => splitMarkdownBlocks(content).map((block, id) => ({ id, block })),
    [content],
  );
  if (blocks.length === 1) {
    return <MarkdownBlock content={blocks[0].block} stripImages={stripImages} />;
  }
  return (
    <>
      {blocks.map(({ id, block }) => (
        <MarkdownBlock key={id} content={block} stripImages={stripImages} />
      ))}
    </>
  );
});

export function AgentMessageText({
  content,
  stripImages = false,
}: {
  content: string;
  stripImages?: boolean;
}) {
  return (
    <div data-agent-message-text className="w-full px-1 py-0.5 text-sm leading-6 text-foreground">
      <StreamingMarkdown content={content} stripImages={stripImages} />
    </div>
  );
}

export function UserMessageBubble({
  mode,
  children,
}: {
  mode: ChatMessage["mode"];
  children: ReactNode;
}) {
  return (
    <div data-chat-message-role="user" className="flex flex-col items-end gap-1 pt-3 first:pt-0">
      <div className="max-w-[78%] rounded-[14px] bg-accent/90 px-4 py-2.5 text-sm leading-relaxed text-foreground">
        {children}
      </div>
      <AgentMessageModeLabel mode={mode} />
    </div>
  );
}
