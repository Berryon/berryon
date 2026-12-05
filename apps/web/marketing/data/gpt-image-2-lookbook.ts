export const GPT_IMAGE_2_PROOF_DATE = "2026-10-21";
export const GPT_IMAGE_2_OG_SRC = "/gpt-image-2/og.webp";

export type GptImage2LookbookStill = {
  id: "terrace" | "window" | "stair" | "colonnade" | "pool" | "atelier" | "plate";
  src: string;
  width: number;
  height: number;
  taskId: string;
  branded: boolean;
  prompt: string;
};

export const gptImage2Lookbook = [
  {
    id: "terrace",
    src: "/gpt-image-2/terrace.webp",
    width: 1536,
    height: 864,
    taskId: "task_01M5E41QGQFC36YHDR0DZJHSJV",
    branded: false,
    prompt:
      "Cinematic 16:9 luxury fashion campaign still. An elevated limestone terrace at late golden hour, quiet sea haze beyond a low plaster parapet. A charcoal wool coat is draped over a low travertine chair. One hand rests on the chair back; the face and the rest of the body stay out of frame. A hard rake of warm light from camera left throws a long shadow across honed stone. Elevated, quiet, photoreal. No product, no bottle, no jar, no plant still life, no label, no lettering anywhere.",
  },
  {
    id: "window",
    src: "/gpt-image-2/window.webp",
    width: 1024,
    height: 1280,
    taskId: "task_01M5E41R2P4JZRDF4763G2KR7T",
    branded: false,
    prompt:
      "Vertical 4:5 high-end lookbook still. A person seen only from behind stands at a tall black steel window in a pale elevated apartment. Late afternoon sun cuts across a camel wool coat and a honed stone floor. The face stays turned away and unreadable; no portrait. A sheer linen curtain and one empty ceramic cup on the sill. Dramatic natural light, human trace, quiet luxury. No bottle, no jar, no product packshot, no label, no lettering anywhere.",
  },
  {
    id: "stair",
    src: "/gpt-image-2/stair.webp",
    width: 1024,
    height: 1536,
    taskId: "task_01M5E41RG6C1Q25MKW8228J07A",
    branded: false,
    prompt:
      "Vertical 2:3 campaign still inside a quiet travertine stair hall. Cool daylight falls from a high clerestory and rakes across stone treads. A navy wool coat hangs over the rail. A hand holds the rail and is cropped above the wrist; no face, no full body. Elevated museum-like space, photoreal, long shadow. No product, no bottle, no jar, no signage, no lettering anywhere.",
  },
  {
    id: "colonnade",
    src: "/gpt-image-2/colonnade.webp",
    width: 864,
    height: 1536,
    taskId: "task_01M5E41RXTASH77WGGZXYECP7V",
    branded: false,
    prompt:
      "Vertical 9:16 social campaign still. Blue hour in a long elevated stone colonnade, wet honed stone, one warm lamp. Only the lower half of a walking figure: charcoal coat hem and dark leather shoes, moving away. Face and head stay out of frame. Cinematic, quiet, photoreal. No product, no bottle, no jar, no signage, no lettering anywhere.",
  },
  {
    id: "pool",
    src: "/gpt-image-2/pool.webp",
    width: 1536,
    height: 864,
    taskId: "task_01M5E41SBV9J3MZKX2G871VHW0",
    branded: false,
    prompt:
      "Cinematic 16:9 dusk campaign still of an empty rooftop pool edge high above a soft city haze. Honed pale stone, one folded oatmeal linen towel, a single empty water glass. A bare forearm rests on the coping; the face stays out of frame. Long blue shadow, quiet luxury, photoreal. No bottle, no jar, no logo, no label, no lettering anywhere.",
  },
  {
    id: "atelier",
    src: "/gpt-image-2/atelier.webp",
    width: 1024,
    height: 1280,
    taskId: "task_01M5E41SRPKCS9PRD7C1GMV84F",
    branded: false,
    prompt:
      "Vertical 4:5 lookbook still in a high-ceiling plaster atelier. North light rakes across a dress form wearing an oatmeal linen coat. A tailor's hand pins the shoulder; the face stays out of frame. Stone table, chalk dust, black scissors. Elevated workshop, photoreal, dramatic natural light. No product packshot, no bottle, no jar, no brand label, no lettering anywhere.",
  },
  {
    id: "plate",
    src: "/gpt-image-2/plate.webp",
    width: 1024,
    height: 1280,
    taskId: "task_01M5E41T59G4F1S80Q7NS4ZYBG",
    branded: true,
    prompt:
      'Vertical 4:5 night fashion still in a quiet limestone corridor. A small brushed-steel room plate beside a doorway reads exactly "berryon.ai" in small clean sans-serif letters, sharp and correctly spelled, modest in scale. A charcoal wool coat hangs on a hook in a shaft of cool light. One hand rests near the plate; the face stays out of frame. Elevated, photoreal. No product, no bottle, no jar. The only readable text is berryon.ai.',
  },
] as const satisfies readonly GptImage2LookbookStill[];

export type GptImage2LookbookId = (typeof gptImage2Lookbook)[number]["id"];

export function gptImage2StillSpec(still: { width: number; height: number; taskId: string }) {
  return `GPT Image 2 · medium · ${still.width}×${still.height} · ${GPT_IMAGE_2_PROOF_DATE} · ${still.taskId}`;
}
