export const GPT_VS_NANO_PROOF_DATE = "2026-10-20";
export const GPT_VS_NANO_OG_SRC = "/gpt-image-2-vs-nano-banana-2/og.webp";

export type GptVsNanoBriefId = "watch" | "gallery" | "harbor";

type Still = {
  src: string;
  width: number;
  height: number;
  taskId: string;
};

export type GptVsNanoBrief = {
  id: GptVsNanoBriefId;
  aspectRatio: "16:9" | "9:16";
  branded: boolean;
  prompt: string;
  gpt: Still;
  nano: Still;
};

export const gptVsNanoBriefs: readonly GptVsNanoBrief[] = [
  {
    id: "watch",
    aspectRatio: "16:9",
    branded: false,
    prompt:
      "Cinematic 16:9 luxury campaign still. A titanium field watch with a dark leather strap lies on a honed black basalt slab. One hard rake of late-afternoon light from camera left catches the brushed case and sapphire crystal, then throws a long shadow across the stone. A linen shirt cuff and two fingers rest at the slab edge; the face stays out of frame. Quiet charcoal plaster wall, elevated interior, no box, no bottle, no label, no lettering anywhere.",
    gpt: {
      src: "/gpt-image-2-vs-nano-banana-2/watch-gpt.webp",
      width: 1536,
      height: 864,
      taskId: "task_01M5BHCK7ZJN3GSW2EKQDJYBEW",
    },
    nano: {
      src: "/gpt-image-2-vs-nano-banana-2/watch-nano.webp",
      width: 1376,
      height: 768,
      taskId: "task_01M5BHCKK4KH2P418CVMT4P4QG",
    },
  },
  {
    id: "gallery",
    aspectRatio: "9:16",
    branded: true,
    prompt:
      'Vertical 9:16 night fashion still in an empty pale limestone gallery. A dark stone wall fills the left third. Clean white sans-serif letters on that wall read exactly "berryon.ai" on one line, sharp and correctly spelled. The rest of the room is elevated empty space: a low travertine bench and one cool shaft of light in deep shadow. A charcoal wool sleeve and a hand rest on the bench edge; the face stays out of frame. No product, no bottle. The only readable text is berryon.ai.',
    gpt: {
      src: "/gpt-image-2-vs-nano-banana-2/gallery-gpt.webp",
      width: 864,
      height: 1536,
      taskId: "task_01M5BHCKBJX2W3TDVQEP9ND2GN",
    },
    nano: {
      src: "/gpt-image-2-vs-nano-banana-2/gallery-nano.webp",
      width: 768,
      height: 1376,
      taskId: "task_01M5BHCKD46RA8X6NTAKJSGV2E",
    },
  },
  {
    id: "harbor",
    aspectRatio: "16:9",
    branded: false,
    prompt:
      "Cinematic 16:9 blue-hour harbor still in thick fog. A single warm pier lamp reflects in still black water. An empty elevated concrete walkway crosses the foreground, with wet stone and a long shadow. Quiet luxury campaign atmosphere, no people, no named boats, no signage, no bottle, no lettering anywhere.",
    gpt: {
      src: "/gpt-image-2-vs-nano-banana-2/harbor-gpt.webp",
      width: 1536,
      height: 864,
      taskId: "task_01M5BHCKA69Q4MWEEQGM3QSVAV",
    },
    nano: {
      src: "/gpt-image-2-vs-nano-banana-2/harbor-nano.webp",
      width: 1376,
      height: 768,
      taskId: "task_01M5BHCK7YTRYK2N8N3DBKM2SS",
    },
  },
];

export function comparisonStillSpec(input: {
  label: string;
  kind: "gpt" | "nano";
  width: number;
  height: number;
  aspectRatio: string;
  taskId: string;
}): string {
  const setting = input.kind === "gpt" ? "medium" : "1K";
  return `${input.label} · ${setting} · ${input.width}×${input.height} · ${input.aspectRatio} · ${GPT_VS_NANO_PROOF_DATE} · ${input.taskId}`;
}
