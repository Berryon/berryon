type SSEWriter = {
  writeSSE: (event: { event: string; data: string }) => Promise<void>;
};

export function createPlainTextStreamer(stream: SSEWriter) {
  let pendingTag = "";

  const filterChunk = (chunk: string) => {
    let visibleText = "";
    for (const char of chunk) {
      if (!pendingTag) {
        if (char === "<") {
          pendingTag = char;
        } else {
          visibleText += char;
        }
        continue;
      }

      pendingTag += char;
      const invalidOpeningName = pendingTag.length === 2 && !/[a-z_/]/i.test(char);
      const invalidClosingName =
        pendingTag.length === 3 && pendingTag[1] === "/" && !/[a-z_]/i.test(char);
      if (invalidOpeningName || invalidClosingName) {
        visibleText += pendingTag;
        pendingTag = "";
      } else if (char === ">") {
        pendingTag = "";
      }
    }
    return visibleText;
  };

  const emitText = async (text: string) => {
    if (!text) return;
    await stream.writeSSE({
      event: "message_delta",
      data: JSON.stringify({ text }),
    });
  };

  return {
    async start(initialText: string) {
      await stream.writeSSE({ event: "text_segment_start", data: JSON.stringify({}) });
      await emitText(filterChunk(initialText));
    },
    async write(chunk: string) {
      await emitText(filterChunk(chunk));
    },
    async end() {
      await emitText(pendingTag);
      pendingTag = "";
      await stream.writeSSE({ event: "text_segment_end", data: JSON.stringify({}) });
    },
  };
}
