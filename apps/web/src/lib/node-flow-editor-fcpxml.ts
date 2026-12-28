import { NODE_FLOW_EDITOR_FRAME_RATE, type NodeFlowEditorCut } from "./node-flow-editor-cut";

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

const AUDIO_FILTERS = {
  audiolevels: { name: "Audio Levels", parameter: "Level", id: "level", min: 0, max: 3.98109 },
  audiopan: { name: "Audio Pan", parameter: "Pan", id: "pan", min: -1, max: 1 },
};

function audioFilter(effect: keyof typeof AUDIO_FILTERS, value: number): string {
  const { name, parameter, id, min, max } = AUDIO_FILTERS[effect];
  const clamped = Math.min(max, Math.max(min, value));
  return [
    `<filter><effect>`,
    `<name>${name}</name>`,
    `<effectid>${effect}</effectid>`,
    `<effectcategory>${effect}</effectcategory>`,
    `<effecttype>${effect}</effecttype>`,
    `<mediatype>audio</mediatype>`,
    `<parameter>`,
    `<name>${parameter}</name>`,
    `<parameterid>${id}</parameterid>`,
    `<valuemin>${min}</valuemin>`,
    `<valuemax>${max}</valuemax>`,
    `<value>${Math.round(clamped * 1e6) / 1e6}</value>`,
    `</parameter>`,
    `</effect></filter>`,
  ].join("");
}

function videoSampleCharacteristics(width: number, height: number): string {
  return `<video><samplecharacteristics><width>${width}</width><height>${height}</height></samplecharacteristics></video>`;
}

interface SourceFile {
  fileName: string;
  sourceDurationFrames: number;
  channels: number;
  size?: { width: number; height: number };
}

function audioSampleCharacteristics(channels: number): string {
  return `<audio><samplecharacteristics><depth>16</depth><samplerate>48000</samplerate></samplecharacteristics><channelcount>${channels}</channelcount></audio>`;
}

function createFileRegistry(): (file: SourceFile) => string {
  const ids = new Map<string, string>();
  return ({ fileName, sourceDurationFrames, channels, size }) => {
    const existing = ids.get(fileName);
    if (existing) return `<file id="${existing}"/>`;
    const id = `file-${ids.size + 1}`;
    ids.set(fileName, id);
    return [
      `<file id="${id}">`,
      `<name>${escapeText(fileName)}</name>`,
      `<pathurl>${escapeAttribute(`file://localhost/${encodeURIComponent(fileName)}`)}</pathurl>`,
      rateNode(NODE_FLOW_EDITOR_FRAME_RATE),
      `<duration>${sourceDurationFrames}</duration>`,
      `<media>`,
      size ? videoSampleCharacteristics(size.width, size.height) : "",
      channels > 0 ? audioSampleCharacteristics(channels) : "",
      `</media>`,
      `</file>`,
    ].join("");
  };
}

interface ClipTime {
  sourceInFrames: number;
  sourceOutFrames: number;
  timelineInFrames: number;
  timelineOutFrames: number;
}

interface LinkedItem {
  id: string;
  mediaType: "video" | "audio";
  trackIndex: number;
  clipIndex: number;
}

function linkNodes(items: readonly LinkedItem[]): string {
  if (items.length < 2) return "";
  return items
    .map(({ id, mediaType, trackIndex, clipIndex }) =>
      [
        `<link>`,
        `<linkclipref>${id}</linkclipref>`,
        `<mediatype>${mediaType}</mediatype>`,
        `<trackindex>${trackIndex}</trackindex>`,
        `<clipindex>${clipIndex}</clipindex>`,
        mediaType === "audio" ? `<groupindex>1</groupindex>` : "",
        `</link>`,
      ].join(""),
    )
    .join("");
}

function clipItemNode(
  id: string,
  name: string,
  sourceDuration: number,
  time: ClipTime,
  inner: string,
): string {
  return [
    `<clipitem id="${id}">`,
    `<name>${escapeText(name)}</name>`,
    `<duration>${sourceDuration}</duration>`,
    rateNode(NODE_FLOW_EDITOR_FRAME_RATE),
    `<in>${time.sourceInFrames}</in>`,
    `<out>${time.sourceOutFrames}</out>`,
    `<start>${time.timelineInFrames}</start>`,
    `<end>${time.timelineOutFrames}</end>`,
    `<enabled>TRUE</enabled>`,
    inner,
    `</clipitem>`,
  ].join("");
}

interface Sound {
  id: string;
  name: string;
  file: SourceFile;
  time: ClipTime;
  volume: number;
  video?: LinkedItem;
}

function soundTracks(
  sounds: readonly Sound[],
  firstTrack: number,
  declare: (file: SourceFile) => string,
): { tracks: string[]; linksByVideo: Map<string, LinkedItem[]> } {
  const width = Math.max(0, ...sounds.map(({ file }) => file.channels));
  const items: string[][] = Array.from({ length: width }, () => []);
  const linksByVideo = new Map<string, LinkedItem[]>();
  for (const { id, name, file, time, volume, video } of sounds) {
    const channels: LinkedItem[] = Array.from({ length: file.channels }, (_, index) => ({
      id: `${id}-${index + 1}`,
      mediaType: "audio",
      trackIndex: firstTrack + index,
      clipIndex: items[index]!.length + 1,
    }));
    const links = [...(video ? [video] : []), ...channels];
    if (video) linksByVideo.set(video.id, links);
    for (const [index, channel] of channels.entries()) {
      const inner = [
        declare(file),
        audioFilter("audiolevels", volume),
        channels.length > 1 ? audioFilter("audiopan", index === 0 ? -1 : 1) : "",
        `<sourcetrack><mediatype>audio</mediatype><trackindex>${index + 1}</trackindex></sourcetrack>`,
        linkNodes(links),
      ].join("");
      items[index]!.push(clipItemNode(channel.id, name, file.sourceDurationFrames, time, inner));
    }
  }
  return {
    tracks: items.map(
      (entries, index) =>
        `<track>${entries.join("")}<outputchannelindex>${(index % 2) + 1}</outputchannelindex></track>`,
    ),
    linksByVideo,
  };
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
    `<duration>${duration}</duration>`,
    rateNode(NODE_FLOW_EDITOR_FRAME_RATE),
    `<in>0</in>`,
    `<out>${duration}</out>`,
    `<start>${startFrames}</start>`,
    `<end>${endFrames}</end>`,
    `<enabled>TRUE</enabled>`,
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
  const declare = createFileRegistry();
  const track = (items: string[]) => (items.length > 0 ? `<track>${items.join("")}</track>` : "");
  const shots = cut.clips.map((clip, index) => ({
    clip,
    file: {
      fileName: clip.fileName,
      sourceDurationFrames: clip.sourceDurationFrames,
      channels: clip.audioChannels,
      size: { width: clip.width, height: clip.height },
    },
    item: {
      id: `clip-${index + 1}`,
      mediaType: "video" as const,
      trackIndex: 1,
      clipIndex: index + 1,
    },
  }));
  const videoFiles = shots.map(({ file }) => declare(file));
  const shotSound = soundTracks(
    shots.map(({ clip, file, item }, index) => ({
      id: `shotaudio-${index + 1}`,
      name: clip.title || clip.fileName,
      file,
      time: clip,
      volume: cut.shotAudioVolume,
      video: item,
    })),
    1,
    declare,
  );
  const videoItems = shots.map(({ clip, item }, index) =>
    clipItemNode(
      item.id,
      clip.title || clip.fileName,
      clip.sourceDurationFrames,
      clip,
      `${videoFiles[index]}<sourcetrack><mediatype>video</mediatype><trackindex>1</trackindex></sourcetrack>${linkNodes(shotSound.linksByVideo.get(item.id) ?? [])}`,
    ),
  );
  const captionItems = cut.captions.map((caption, index) =>
    captionGeneratorNode(caption.text, caption.startFrames, caption.endFrames, index),
  );
  const audioTracks = [...shotSound.tracks];
  for (const kind of ["music", "voiceover"] as const) {
    const sounds = cut.audio
      .filter((entry) => entry.kind === kind)
      .map((entry, index) => ({
        id: `${kind}-${index + 1}`,
        name: entry.fileName,
        file: entry,
        time: entry,
        volume: entry.volume,
      }));
    audioTracks.push(...soundTracks(sounds, audioTracks.length + 1, declare).tracks);
  }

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
    `<numOutputChannels>2</numOutputChannels>`,
    `<format><samplecharacteristics><depth>16</depth><samplerate>48000</samplerate></samplecharacteristics></format>`,
    ...audioTracks,
    `</audio>`,
    `</media>`,
    `</sequence>`,
    `</xmeml>`,
    "",
  ].join("\n");
}
