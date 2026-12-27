import type { NodeFlowEditorCut } from "./node-flow-editor-cut";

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

function fileRateNode(timebase: number): string {
  return `<rate><timebase>${timebase}</timebase></rate>`;
}

function linearToDb(volume: number): number {
  if (volume <= 0) return -96;
  return Math.round(20 * Math.log10(volume) * 100) / 100;
}

function audioLevelsFilter(volume: number): string {
  if (volume >= 1) return "";
  return [
    `<filter>`,
    `<effect>`,
    `<name>Audio Levels</name>`,
    `<effectid>audiolevels</effectid>`,
    `<effectcategory>audio</effectcategory>`,
    `<effecttype>audio</effecttype>`,
    `<mediatype>audio</mediatype>`,
    `<parameter>`,
    `<parameterid>level</parameterid>`,
    `<name>Level</name>`,
    `<value>${linearToDb(volume)}</value>`,
    `</parameter>`,
    `</effect>`,
    `</filter>`,
  ].join("");
}

function videoSampleCharacteristics(width: number, height: number): string {
  return `<video><samplecharacteristics><width>${width}</width><height>${height}</height></samplecharacteristics></video>`;
}

function audioSampleCharacteristics(): string {
  return `<audio><channelcount>2</channelcount><samplecharacteristics><samplerate>48000</samplerate><depth>16</depth></samplecharacteristics></audio>`;
}

function fullFileNode(
  id: string,
  fileName: string,
  sourceDuration: number,
  width: number,
  height: number,
  hasVideo: boolean,
): string {
  const media = hasVideo
    ? `${videoSampleCharacteristics(width, height)}${audioSampleCharacteristics()}`
    : audioSampleCharacteristics();
  return [
    `<file id="${id}">`,
    `<name>${escapeText(fileName)}</name>`,
    `<pathurl>${escapeAttribute(`file://localhost/${encodeURIComponent(fileName)}`)}</pathurl>`,
    fileRateNode(30),
    `<duration>${sourceDuration}</duration>`,
    `<media>${media}</media>`,
    `</file>`,
  ].join("");
}

interface FileRegistry {
  ref: (fileName: string, kind: "video" | "audio", sourceDuration: number) => string;
}

function createFileRegistry(cut: NodeFlowEditorCut): FileRegistry {
  const fileIds = new Map<string, string>();
  const declared = new Set<string>();
  const ref = (fileName: string, kind: "video" | "audio", sourceDuration: number): string => {
    let id = fileIds.get(fileName);
    if (!id) {
      id = `file-${fileIds.size + 1}`;
      fileIds.set(fileName, id);
    }
    if (declared.has(id)) return `<file id="${id}"/>`;
    declared.add(id);
    return fullFileNode(id, fileName, sourceDuration, cut.width, cut.height, kind === "video");
  };
  return { ref };
}

interface ClipTime {
  sourceInFrames: number;
  sourceOutFrames: number;
  timelineInFrames: number;
  timelineOutFrames: number;
}

function linkNode(targetId: string): string {
  return `<link><linkclipref>${targetId}</linkclipref></link>`;
}

function clipItemNode(id: string, name: string, time: ClipTime, inner: string): string {
  const duration = time.timelineOutFrames - time.timelineInFrames;
  return [
    `<clipitem id="${id}">`,
    `<name>${escapeText(name)}</name>`,
    `<enabled>TRUE</enabled>`,
    `<duration>${duration}</duration>`,
    rateNode(30),
    `<start>${time.timelineInFrames}</start>`,
    `<end>${time.timelineOutFrames}</end>`,
    inner,
    `<in>${time.sourceInFrames}</in>`,
    `<out>${time.sourceOutFrames}</out>`,
    `</clipitem>`,
  ].join("");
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
    `<start>${startFrames}</start>`,
    `<end>${endFrames}</end>`,
    `<in>0</in>`,
    `<out>${duration}</out>`,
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
  const files = createFileRegistry(cut);
  const track = (items: string[]) => (items.length > 0 ? `<track>${items.join("")}</track>` : "");
  const music = cut.audio.filter((entry) => entry.kind === "music");
  const voiceovers = cut.audio.filter((entry) => entry.kind === "voiceover");

  const videoItems = cut.clips.map((clip, index) => {
    const videoId = `clip-${index + 1}`;
    const audioId = `shotaudio-${index + 1}`;
    const file = files.ref(
      clip.fileName,
      "video",
      Math.max(clip.sourceOutFrames, clip.sourceDurationFrames),
    );
    return clipItemNode(videoId, clip.title || clip.fileName, clip, `${linkNode(audioId)}${file}`);
  });

  const shotAudioItems = cut.clips.map((clip, index) => {
    const videoId = `clip-${index + 1}`;
    const audioId = `shotaudio-${index + 1}`;
    const file = files.ref(
      clip.fileName,
      "video",
      Math.max(clip.sourceOutFrames, clip.sourceDurationFrames),
    );
    const filter = audioLevelsFilter(cut.shotAudioVolume);
    return clipItemNode(audioId, clip.fileName, clip, `${linkNode(videoId)}${file}${filter}`);
  });

  const captionItems = cut.captions.map((caption, index) =>
    captionGeneratorNode(caption.text, caption.startFrames, caption.endFrames, index),
  );

  const musicItems = music.map((entry, index) => {
    const id = `audio-${index + 1}`;
    const file = files.ref(entry.fileName, "audio", entry.sourceDurationFrames);
    const filter = audioLevelsFilter(entry.volume);
    return clipItemNode(id, entry.fileName, entry, `${file}${filter}`);
  });

  const voiceoverItems = voiceovers.map((entry, index) => {
    const id = `audio-${music.length + index + 1}`;
    const file = files.ref(entry.fileName, "audio", entry.sourceDurationFrames);
    return clipItemNode(id, entry.fileName, entry, file);
  });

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
    ...(shotAudioItems.length > 0 ? [track(shotAudioItems)] : []),
    ...(musicItems.length > 0 ? [track(musicItems)] : []),
    ...(voiceoverItems.length > 0 ? [track(voiceoverItems)] : []),
    `</audio>`,
    `</media>`,
    `</sequence>`,
    `</xmeml>`,
    "",
  ].join("\n");
}
