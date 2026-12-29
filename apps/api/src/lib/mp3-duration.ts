const mpeg1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const mpeg2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];

export function readMp3DurationSeconds(data: Buffer): number | null {
  let offset = 0;
  if (data.toString("latin1", 0, 3) === "ID3") {
    if (data.length < 10 || data[3] < 2 || data[3] > 4) return null;
    let size = 0;
    for (const byte of data.subarray(6, 10)) {
      if (byte >= 128) return null;
      size = size * 128 + byte;
    }
    offset = 10 + size + (data[3] === 4 && data[5] & 16 ? 10 : 0);
  }
  let frames = 0;
  let declared: number | undefined;
  let secondsPerFrame = 0;
  while (offset < data.length) {
    if (data.length - offset === 128 && data.toString("latin1", offset, offset + 3) === "TAG")
      break;
    if (offset + 4 > data.length) return null;
    const header = data.readUInt32BE(offset);
    const version = (header >>> 19) & 3;
    if (header >>> 21 !== 2047 || version === 1 || ((header >>> 17) & 3) !== 1) return null;
    const full = version === 3;
    const bitrate = (full ? mpeg1 : mpeg2)[(header >>> 12) & 15];
    const rate = [44100, 48000, 32000][(header >>> 10) & 3] / (full ? 1 : version === 2 ? 2 : 4);
    if (!bitrate || !rate) return null;
    const samples = full ? 1152 : 576;
    const length = Math.floor((samples * 125 * bitrate) / rate) + ((header >>> 9) & 1);
    if (offset + length > data.length) return null;
    if (frames === 0) {
      secondsPerFrame = samples / rate;
      const mono = ((header >>> 6) & 3) === 3;
      const side = full ? (mono ? 17 : 32) : mono ? 9 : 17;
      const tag = offset + 4 + (header & 65536 ? 0 : 2) + side;
      const marker = data.toString("latin1", tag, tag + 4);
      if (marker === "Xing" || marker === "Info") {
        if (tag + 12 > offset + length) return null;
        if (data.readUInt32BE(tag + 4) & 1) declared = data.readUInt32BE(tag + 8);
      }
    } else if (secondsPerFrame !== samples / rate) return null;
    frames++;
    offset += length;
  }
  if (frames < 2 || (declared !== undefined && declared !== frames - 1)) return null;
  return (declared ?? frames) * secondsPerFrame;
}
