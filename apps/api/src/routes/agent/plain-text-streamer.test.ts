import { describe, expect, it } from "vitest";
import { createPlainTextStreamer, stripMessageEnvelopeTags } from "./plain-text-streamer";

type Event = { event: string; data: string };

function visibleText(events: Event[]) {
  return events
    .filter((event) => event.event === "message_delta")
    .map((event) => (JSON.parse(event.data) as { text: string }).text)
    .join("");
}

describe("plain text streamer", () => {
  it("removes message envelope tags split across chunks", async () => {
    const events: Event[] = [];
    const streamer = createPlainTextStreamer({
      writeSSE: async (event) => {
        events.push(event);
      },
    });

    await streamer.start("Preface <");
    for (const chunk of ["mes", "sage", ">", "Reply", "</m", "essage", ">"]) {
      await streamer.write(chunk);
    }
    await streamer.end();

    expect(visibleText(events)).toBe("Preface Reply");
  });

  it("preserves non-protocol angle-bracket text without waiting for stream end", async () => {
    const events: Event[] = [];
    const streamer = createPlainTextStreamer({
      writeSSE: async (event) => {
        events.push(event);
      },
    });

    await streamer.start("Use <");
    await streamer.write("Button>Save</Button>, Array<T>, <https://example.com>, and 2 < 3.");

    expect(visibleText(events)).toBe(
      "Use <Button>Save</Button>, Array<T>, <https://example.com>, and 2 < 3.",
    );
  });

  it("strips only message envelope tags from persisted fallback text", () => {
    expect(
      stripMessageEnvelopeTags(
        "Use <Button>Save</Button>. <message>Keep this reply.</message> Array<T>.",
      ),
    ).toBe("Use <Button>Save</Button>. Keep this reply. Array<T>.");
  });
});
