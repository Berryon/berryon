import { extractMessagePayload, parseMessages } from "./xml-parser";

interface AgentTextStreamWriter {
  writeSSE: (event: { event: string; data: string }) => Promise<void>;
}

export interface AgentTextStreamResult {
  rawText: string;
  messageTexts: string[];
  hasMessageTag: boolean;
}

export class AgentTextStreamParser {
  private fullText = "";
  private insideMessage = false;
  private everEnteredMessage = false;
  private tagBuffer = "";

  constructor(private readonly stream: AgentTextStreamWriter) {}

  async push(chunk: string): Promise<void> {
    this.fullText += chunk;
    let pendingText = "";

    for (const character of chunk) {
      if (character === "<") {
        if (pendingText && this.insideMessage) {
          await this.emitDelta(pendingText);
          pendingText = "";
        }
        this.tagBuffer = "<";
        continue;
      }

      if (this.tagBuffer) {
        this.tagBuffer += character;
        if (character === ">") {
          await this.finishTag();
        }
        continue;
      }

      if (this.insideMessage) pendingText += character;
    }

    if (pendingText) await this.emitDelta(pendingText);
  }

  async finish(): Promise<AgentTextStreamResult> {
    const messageTexts = parseMessages(this.fullText).map((message) => message.text);
    const outsideMessageText = extractMessagePayload(this.fullText).outsideText;

    if (!this.everEnteredMessage && this.fullText.trim()) {
      const cleanText = this.fullText.replace(/<\/?[a-z_]+[^>]*>/gi, "").trim();
      if (cleanText) {
        await this.stream.writeSSE({ event: "text_segment_start", data: "{}" });
        await this.emitDelta(cleanText);
        await this.stream.writeSSE({ event: "text_segment_end", data: "{}" });
        messageTexts.push(cleanText);
      }
    }

    if (this.everEnteredMessage && outsideMessageText) {
      await this.emitDelta(outsideMessageText);
      messageTexts.push(outsideMessageText);
    }

    return {
      rawText: this.fullText,
      messageTexts,
      hasMessageTag: this.everEnteredMessage,
    };
  }

  private async finishTag(): Promise<void> {
    if (this.tagBuffer === "<message>") {
      this.insideMessage = true;
      this.everEnteredMessage = true;
      await this.stream.writeSSE({ event: "text_segment_start", data: "{}" });
    } else if (this.tagBuffer === "</message>") {
      this.insideMessage = false;
      await this.stream.writeSSE({ event: "text_segment_end", data: "{}" });
    }
    this.tagBuffer = "";
  }

  private async emitDelta(text: string): Promise<void> {
    await this.stream.writeSSE({
      event: "message_delta",
      data: JSON.stringify({ text }),
    });
  }
}
