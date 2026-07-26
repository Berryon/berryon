type SSEWriter = {
  writeSSE: (event: { event: string; data: string }) => Promise<void>;
};

const MESSAGE_ENVELOPE_TAGS = ["<message>", "</message>"];

function isMessageEnvelopeTag(value: string) {
  const normalized = value.toLowerCase();
  return MESSAGE_ENVELOPE_TAGS.includes(normalized);
}

function isMessageEnvelopePrefix(value: string) {
  const normalized = value.toLowerCase();
  return MESSAGE_ENVELOPE_TAGS.some((tag) => tag.startsWith(normalized));
}

export function stripMessageEnvelopeTags(text: string) {
  return text.replace(/<\/?message>/gi, "");
}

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
      if (isMessageEnvelopeTag(pendingTag)) {
        pendingTag = "";
      } else if (!isMessageEnvelopePrefix(pendingTag)) {
        visibleText += pendingTag;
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
