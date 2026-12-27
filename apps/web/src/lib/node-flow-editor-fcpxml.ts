import type {
  NodeFlowEditorCut,
  NodeFlowEditorCutAudio,
  NodeFlowEditorCutClip,
} from "./node-flow-editor-cut";

function isValidXmlChar(codePoint: number): boolean {
  return (
    codePoint === 0x09 ||
    codePoint === 0x0a ||
    codePoint === 0x0d ||
    (codePoint >= 0x20 && codePoint <= 0xd7ff) ||
    (codePoint >= 0xe000 && codePoint <= 0xfffd) ||
    (codePoint >= 0x10000 && codePoint <= 0x10ffff)
  );
}

function cleanText(value: string): string {
  let result = "";
  for (const char of value) {
    if (isValidXmlChar(char.codePointAt(0) ?? 0)) result += char;
  }
  return result;
}

function escapeText(value: string): string {
  return cleanText(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escapeAttribute(value: string): string {
  return cleanText(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function rateNode(timebase: number): string {
  return `<rate><timebase>${timebase}</timebase><ntsc>FALSE</ntsc></rate>`;
}

function fileNode(
  id: string,
  fileName: string,
  width: number,
  height: number,
  sourceDuration: number,
): string {
  const videoSample = `<video><samplecharacteristics><width>${width}</width><height>${height}</height></samplecharacteristics></video>`;
  return [
    `<file id="${id}">`,
    `<name>${escapeText(fileName)}</name>`,
    `<pathurl>${escapeAttribute(`file://localhost/${fileName}`)}</pathurl>`,
    rateNode(30),
    `<duration>${sourceDuration}</duration>`,
    `<media>${videoSample}</media>`,
    `</file>`,
  ].join("");
}

function audioFileNode(id: string, fileName: string): string {
  return [
    `<file id="${id}">`,
    `<name>${escapeText(fileName)}</name>`,
    `<pathurl>${escapeAttribute(`file://localhost/${fileName}`)}</pathurl>`,
    rateNode(30),
    `</file>`,
  ].join("");
}

function clipItemNode(
  id: string,
  name: string,
  clip: Pick<
    NodeFlowEditorCutClip,
    "sourceInFrames" | "sourceOutFrames" | "timelineInFrames" | "timelineOutFrames"
  >,
  inner: string,
): string {
  const duration = clip.timelineOutFrames - clip.timelineInFrames;
  return [
    `<clipitem id="${id}">`,
    `<name>${escapeText(name)}</name>`,
    `<enabled>TRUE</enabled>`,
    `<duration>${duration}</duration>`,
    rateNode(30),
    `<start>${clip.sourceInFrames}</start>`,
    `<end>${clip.sourceOutFrames}</end>`,
    `<in>${clip.timelineInFrames}</in>`,
    `<out>${clip.timelineOutFrames}</out>`,
    inner,
    `</clipitem>`,
  ].join("");
}

function videoClipNode(
  clip: NodeFlowEditorCutClip,
  index: number,
  width: number,
  height: number,
): string {
  const id = `clip-${index + 1}`;
  const fileId = `file-${index + 1}`;
  return clipItemNode(
    id,
    clip.title || clip.fileName,
    clip,
    fileNode(
      fileId,
      clip.fileName,
      width,
      height,
      Math.max(clip.sourceOutFrames, clip.sourceDurationFrames),
    ),
  );
}

function audioClipNode(audio: NodeFlowEditorCutAudio, index: number): string {
  const id = `audio-${index + 1}`;
  const fileId = `audiofile-${index + 1}`;
  return clipItemNode(id, audio.fileName, audio, audioFileNode(fileId, audio.fileName));
}

function captionGeneratorNode(
  text: string,
  startFrames: number,
  endFrames: number,
  index: number,
): string {
  const duration = endFrames - startFrames;
  return [
    `<generatoritem id="generator-${index + 1}">`,
    `<name>Caption</name>`,
    `<enabled>TRUE</enabled>`,
    `<duration>${duration}</duration>`,
    rateNode(30),
    `<start>0</start>`,
    `<end>${duration}</end>`,
    `<in>${startFrames}</in>`,
    `<out>${endFrames}</out>`,
    `<anamorphic>FALSE</anamorphic>`,
    `<pixelaspectratio>square</pixelaspectratio>`,
    `<fielddominance>none</fielddominance>`,
    `<effect>`,
    `<name>Basic Text</name>`,
    `<effectid>text</effectid>`,
    `<effectcategory>generator</effectcategory>`,
    `<effecttype>generator</effecttype>`,
    `<mediatype>generator</mediatype>`,
    `<parameter>`,
    `<parameterid>string</parameterid>`,
    `<name>string</name>`,
    `<value>${escapeText(text)}</value>`,
    `</parameter>`,
    `</effect>`,
    `</generatoritem>`,
  ].join("");
}

export function buildNodeFlowFcpxml(cut: NodeFlowEditorCut): string {
  const track = (items: string[]) => (items.length > 0 ? `<track>${items.join("")}</track>` : "");
  const music = cut.audio.filter((entry) => entry.kind === "music");
  const voiceovers = cut.audio.filter((entry) => entry.kind === "voiceover");
  const videoItems = cut.clips.map((clip, index) =>
    videoClipNode(clip, index, cut.width, cut.height),
  );
  const captionItems = cut.captions.map((caption, index) =>
    captionGeneratorNode(caption.text, caption.startFrames, caption.endFrames, index),
  );

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<!DOCTYPE xmeml>`,
    `<xmeml version="5">`,
    `<sequence id="sequence-1">`,
    `<name>Film</name>`,
    `<duration>${cut.totalFrames}</duration>`,
    rateNode(cut.frameRate),
    `<media>`,
    `<video>`,
    `<format><samplecharacteristics><width>${cut.width}</width><height>${cut.height}</height></samplecharacteristics></format>`,
    track(videoItems),
    track(captionItems),
    `</video>`,
    `<audio>`,
    ...(music.length > 0 ? [track(music.map((entry, i) => audioClipNode(entry, i)))] : []),
    ...(voiceovers.length > 0
      ? [track(voiceovers.map((entry, i) => audioClipNode(entry, i + music.length)))]
      : []),
    `</audio>`,
    `</media>`,
    `</sequence>`,
    `</xmeml>`,
    "",
  ].join("\n");
}
