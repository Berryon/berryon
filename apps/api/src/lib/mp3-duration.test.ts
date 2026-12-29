import { expect, it } from "vitest";
import { readMp3DurationSeconds } from "./mp3-duration";

function frame(high = false) {
  const data = Buffer.alloc(high ? 626 : 417);
  data.writeUInt32BE(high ? 0xfffbb000 : 0xfffb9000);
  return data;
}

it("measures MPEG-1 Layer III audio after a synchsafe ID3v2 tag", () => {
  const tag = Buffer.alloc(140);
  tag.write("ID3");
  tag[3] = 4;
  tag[8] = 1;
  tag[9] = 2;
  const audio = Buffer.concat(Array.from({ length: 100 }, () => frame()));
  for (const bytes of [audio, Buffer.concat([tag, audio])])
    expect(readMp3DurationSeconds(bytes)).toBeCloseTo(115200 / 44100);
});

it.each(["Xing", "Info"])("checks %s counts against complete variable bitrate frames", (marker) => {
  const header = frame();
  header.write(marker, 36);
  header.writeUInt32BE(1, 40);
  header.writeUInt32BE(3, 44);
  const audio = Buffer.concat([header, frame(true), frame(), frame(true)]);
  expect(readMp3DurationSeconds(audio)).toBeCloseTo(3456 / 44100);
  expect(readMp3DurationSeconds(audio.subarray(0, -626))).toBeNull();
});

it("rejects partial frames, invalid tags and garbage", () => {
  for (const bytes of [
    Buffer.alloc(0),
    Buffer.from("ID3"),
    Buffer.alloc(1024, 255),
    Buffer.concat([frame(), frame(), frame().subarray(0, -1)]),
  ])
    expect(readMp3DurationSeconds(bytes)).toBeNull();
});
