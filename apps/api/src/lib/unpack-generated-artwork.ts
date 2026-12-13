import { getActiveFalApiKey, getFalClient } from "./media-byok-context";
import { unpackNanoBanana3EditableSvg } from "./nb3-svg-unpack";

// Both self-hosted generation and the native media service use the same unpacker.
export function unpackGeneratedArtwork(svgText: string) {
  return unpackNanoBanana3EditableSvg(svgText, {
    maxLayers: 64,
    cutoutSubject: getActiveFalApiKey()
      ? async (pngBytes) => {
          const { removeFalBackground } = await import("./fal-ai");
          const file = new File([new Uint8Array(pngBytes)], "subject.png", { type: "image/png" });
          const imageData = await getFalClient().storage.upload(file);
          const cutout = await removeFalBackground({ imageData });
          return cutout.imageData;
        }
      : undefined,
  });
}
