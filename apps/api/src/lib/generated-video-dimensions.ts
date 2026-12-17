function* boxes(data: Buffer, type: string) {
  let offset = 0;
  for (let count = 0; count < 1024 && offset + 8 <= data.length; count++) {
    const size = data.readUInt32BE(offset);
    const header = size === 1 ? 16 : 8;
    if (offset + header > data.length) return;
    const bytes =
      size === 1 ? Number(data.readBigUInt64BE(offset + 8)) : size || data.length - offset;
    if (bytes < header || bytes > data.length - offset) return;
    if (data.toString("latin1", offset + 4, offset + 8) === type) {
      yield data.subarray(offset + header, offset + bytes);
    }
    offset += bytes;
  }
}

export function readGeneratedVideoDimensions(data: Buffer) {
  const movie = boxes(data, "moov").next().value;
  if (!movie) return;
  for (const track of boxes(movie, "trak")) {
    const media = boxes(track, "mdia").next().value;
    const handler = media && boxes(media, "hdlr").next().value;
    if (handler?.toString("latin1", 8, 12) !== "vide") continue;
    const header = boxes(track, "tkhd").next().value;
    if (!header || (header[0] !== 0 && header[0] !== 1)) continue;
    const matrix = header[0] === 1 ? 52 : 40;
    if (header.length < matrix + 44) continue;
    const width = Math.round(header.readUInt32BE(matrix + 36) / 65536);
    const height = Math.round(header.readUInt32BE(matrix + 40) / 65536);
    if (!width || !height) continue;
    const rotated = header.readInt32BE(matrix) === 0 && header.readInt32BE(matrix + 4) !== 0;
    return rotated ? { width: height, height: width } : { width, height };
  }
}
