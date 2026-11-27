import {
  bigHeadPhotoPrompt,
  bigHeadPhotoPromptSlug,
  bigHeadPhotoSettings,
  bigHeadPhotoToolSlug,
} from "./big-head-photo-recipe";
import { futureArtPrompt } from "./future-art-recipe";
import {
  retroGeometricPosterPrompt,
  retroGeometricPosterSettings,
  retroGeometricPosterToolSlug,
} from "./retro-geometric-poster-recipe";

const AUTOMATIC_WATERMARK_PROMPT_SLUG = "automatic-watermark-cleanup";
const MINIMALIST_CUT_PAPER_PROMPT_SLUG = "photo-to-minimalist-cut-paper-collage";
const CLUMSY_SCRIBBLE_PROMPT_SLUG = "clumsy-scribble-ms-paint-redraw";
const VINTAGE_POSTER_PROMPT_SLUG = "photo-to-vintage-poster";
const RISOGRAPH_PROMPT_SLUG = "photo-to-risograph";
const CYANOTYPE_PROMPT_SLUG = "photo-to-cyanotype";
const STIPPLE_PROMPT_SLUG = "photo-to-stipple";
const WOODCUT_PROMPT_SLUG = "photo-to-woodcut";
const ETCHING_PROMPT_SLUG = "photo-to-etching";
const LINOCUT_PROMPT_SLUG = "photo-to-linocut";
const SILKSCREEN_PROMPT_SLUG = "photo-to-silkscreen";
const ANIME_PROMPT_SLUG = "photo-to-anime-redraw";
const WESTERN_COMIC_PROMPT_SLUG = "photo-to-western-comic";
const CLAYMATION_PROMPT_SLUG = "photo-to-claymation";
const DREAMCORE_PROMPT_SLUG = "photo-to-dreamcore";
const FAUVISM_PROMPT_SLUG = "photo-to-fauvism";
const CHRISTMAS_PROMPT_SLUG = "photo-to-christmas";
const GAME_CAMERA_PROMPT_SLUG = "photo-to-game-camera";
const BALD_FILTER_PROMPT_SLUG = "bald-filter-portrait";
const BUZZ_CUT_FILTER_PROMPT_SLUG = "buzz-cut-filter-portrait";

export const automaticWatermarkCleanupPrompt =
  "Use the uploaded image as the only source. First identify removable watermark overlays that the user owns or has permission to edit, including repeated diagonal internal anti-leak text, operator email or timestamp overlays, AI-generated corner labels, platform-generated AI badges, preview-only proof marks, client-proof stamps, draft labels, or other temporary review overlays. Remove only those removable overlays. Reconstruct the covered pixels naturally so the result matches the original scene, background, UI, chart, texture, lighting, product geometry, shadows, faces, and surrounding color. Preserve the original crop, composition, aspect ratio, subject identity, product packaging, legitimate brand marks, copyright notices, creator signatures, stock-photo marks, owned product labels, and all intentional text. If an area is ambiguous, preserve it rather than deleting it. Do not invent new content, new labels, or redesigned details.";

const minimalistCutPaperPrompt =
  "Use the uploaded photo as the only source content. Identify only 2 to 4 semantic anchors that make it immediately recognizable, remove all secondary scenery, and rebuild those anchors as a sparse minimalist deconstructed cut-paper collage on warm off-white fibrous paper. Reduce the complete scene to roughly 5 to 9 main flat paper or dry-brush color blocks, plus only the few fine lines needed for recognition. Use matte paper color, dry-brush ink, subtle screen-print grain, imperfect edges, and a restrained palette sampled from the source. Keep the complete composition within the lower half of the canvas and no wider than 55 percent of the page, leaving at least 70 percent calm negative space. Preserve recognition through silhouette, relative scale, placement, and one distinctive structural or color detail. Do not retain photographic fragments, recreate the full background, add tape, stickers, scrapbook clutter, dense layering, realistic depth, 3D shadows, gradients, glossy vector surfaces, borders, frames, readable text, logos, watermarks, or a before-and-after layout.";

const clumsyScribblePrompt =
  "Redraw the uploaded image in the most clumsy, scribbly, and deliberately amateur way possible. Use a white background and make it look drawn in an old computer painting program with a mouse. Keep the subject vaguely recognizable while using shaky pixel-like lines, awkward proportions, crude flat fills, and an intentionally low-effort finish. Do not polish the result into clean line art or professional illustration.";

const baldFilterPrompt =
  "Remove all scalp hair and show a natural bald head. Keep the same recognizable adult, face, expression, pose, clothes, framing, lighting, and background; change only the hair on the scalp. Do not add text, logos, tattoos, jewelry, or glasses. Photorealistic, same camera angle, natural skin texture, no beautification.";

const buzzCutFilterPrompt =
  "Give this adult a very short 3 mm buzz cut with clippers all over, visible scalp through the even stubble, and a natural hairline. Keep the same recognizable adult, face, expression, pose, clothes, framing, lighting, and background; change only the hairstyle. Do not add text, logos, tattoos, jewelry, or glasses. Photorealistic, same camera angle, natural skin texture, no beautification.";

const vintagePosterPrompt =
  "Transform the uploaded photo into a mid-century vintage print poster. Preserve the main subject, recognizable arrangement, and important identity details. Rebuild the image with a limited ink palette, bold graphic shapes, coarse halftone dots, slightly uneven ink coverage, subtle registration shift, and warm uncoated paper. Avoid glossy 3D rendering, fake brand marks, excessive distressing, generic AI illustration, and invented text.";

const risographPrompt =
  "Transform the uploaded photo into a risograph print. Preserve the main subject, recognizable arrangement, and important identity details. Rebuild the image with fluorescent soy spot inks in pink, teal, yellow, or green, coarse halftone grain, deliberate misregistration and offset color layers, overprint blends, and uncoated paper. Avoid glossy 3D rendering, serum or botanical bottle products, a mid-century vintage-poster look, fake brand marks, invented unreadable text walls, and generic AI illustration.";

const cyanotypePrompt =
  "Transform the uploaded photo into a classic cyanotype photogram print. Preserve the main subject, recognizable arrangement, and silhouette fidelity. Rebuild the image as a 19th-century Prussian-blue blueprint on textured watercolor paper: deep blueprint wash, chemical mottling, paper grain, UV-print unevenness, and pale cream-white silhouettes. Avoid glossy 3D rendering, fluorescent risograph spot inks, mid-century vintage-poster offset color, fake UI chrome, serum or botanical bottle products, fake brand marks, and invented text.";

const stipplePrompt =
  "Transform the uploaded photo into classical hand-inked stipple / pointillism on paper. Preserve the main subject, recognizable arrangement, and important identity details. Rebuild the image as black or limited ink dots on warm uncoated paper, using dot density as shading: denser dots in shadows, sparse dots in lights, readable contours from accumulated points. Keep the source identity readable. Avoid fluorescent risograph spot inks and misregistration, Prussian-blue cyanotype photograms, mid-century vintage-poster offset color, clumsy scribble, cut-paper collage, claymation, glossy 3D rendering, serum or botanical bottle products, fake brand marks, invented text walls, and generic AI illustration.";

const woodcutPrompt =
  "Transform the uploaded photo into a classical woodcut / relief print on cream uncoated paper. Preserve the main subject, recognizable arrangement, and important identity details. Rebuild the image as high-contrast near-black ink with bold carved gouge lines, cross-hatching for midtones, and visible wood grain in the inked areas. Keep contours readable as carved relief, not as fine needle etching, engraving, or linocut as the primary look. Keep the source identity readable. Avoid stipple or pointillist dots, Prussian-blue cyanotype photograms, fluorescent risograph spot inks and misregistration, mid-century vintage-poster offset color, clumsy scribble, cut-paper collage, claymation, glossy 3D rendering, serum or botanical bottle products, fake brand marks, invented text walls, and generic AI illustration.";

const etchingPrompt =
  "Transform the uploaded photo into a classical intaglio etching / copper-plate print on cream uncoated rag paper. Preserve the main subject, recognizable arrangement, and important identity details. Rebuild the image as fine needle-drawn and acid-bitten copper-plate lines with delicate cross-hatching, plate tone from an ink wipe, and a soft plate-mark impression. Use warm brown-black etching ink on cream paper. Keep contours readable as intaglio line, not as bold woodcut gouge relief, laser engraving, stipple or pointillist dots, Prussian-blue cyanotype photograms, fluorescent risograph spot inks, mid-century vintage-poster offset color, serum or botanical bottle products, fake brand marks, invented text walls, or generic AI illustration.";

const linocutPrompt =
  "Transform the uploaded photo into a classical linoleum block print / linocut on cream uncoated paper. Preserve the main subject, recognizable arrangement, and important identity details. Rebuild the image as flat ink planes with clean carved edges and a graphic poster feel. Use a limited 1-2 color palette of near-black ink on cream paper, or black plus one restrained spot color. Keep contours readable as linoleum relief, not as woodcut wood grain and gouge marks, not as intaglio etching fine needle lines, stipple or pointillist dots, Prussian-blue cyanotype photograms, fluorescent risograph spot inks and misregistration, mid-century vintage-poster offset color, industrial rubber molds, clumsy scribble, cut-paper collage, claymation, glossy 3D rendering, serum or botanical bottle products, fake brand marks, invented text walls, or generic AI illustration.";

const silkscreenPrompt =
  "Transform the uploaded photo into a classical silkscreen / screen-print aesthetic print on cream or poster paper. Preserve the main subject, recognizable arrangement, and important identity details. Rebuild as limited spot-color flat ink screens (2-4 colors), bold graphic shapes, posterized tones, slight optional misregistration between color layers, and matte ink. Keep readable as Warhol / pop silkscreen, not as linocut carved planes, woodcut gouge and wood grain, intaglio etching needle lines, stipple or pointillist dots, Prussian-blue cyanotype photograms, fluorescent risograph spot inks and heavy misregistration, mid-century vintage-poster offset color, industrial garment color separations / film positives / mesh LPI / underbase, clumsy scribble, cut-paper collage, claymation, glossy 3D rendering, serum or botanical bottle products, fake brand marks, invented text walls, or generic AI illustration.";

const animePrompt =
  "Transform the uploaded photo into a polished contemporary anime illustration. Preserve the same person's recognizable identity, age, pose, expression, clothing, camera angle, composition, and environment. Use confident clean linework, nuanced cel shading, cinematic color, restrained background painting, and believable mature proportions. Make the result feel like a finished animated film frame. Do not use chibi or kawaii proportions, Western comic halftone, glossy 3D rendering, invented text, logos, watermarks, borders, or extra objects.";

const westernComicPrompt =
  "Transform the uploaded photo into premium Western comic-book art. Preserve the same person's recognizable identity, age, pose, expression, clothing, camera angle, composition, and environment. Use confident hand-inked contours, varied line weight, controlled halftone shadows, subtle paper grain, a restrained print palette, and believable mature proportions. Make the result feel like a composed graphic-novel panel. Do not use anime or chibi features, glossy 3D rendering, captions, speech bubbles, invented text, logos, watermarks, borders, or extra objects.";

const claymationPrompt =
  "Transform the uploaded photo into an unmistakably handmade stop-motion clay puppet or miniature scene, not a realistic photograph with clay texture. Preserve the subject, recognizable identity or species, pose, camera angle, composition, and environment, but simplify everything into chunky hand-sculpted forms. Use clearly modeled clay planes, thick individually shaped hair, fur, petals, leaves, and fabric where relevant, rounded joint construction, visible fingerprints, thumb dents, tool marks, seams, slightly irregular edges, a small tabletop set, practical stop-motion lighting, and shallow depth of field. Use matte plasticine only. Keep people mature and subjects recognizable. Do not use photoreal skin, fur, petals, or fabric, glossy plastic, generic 3D CGI, anime, chibi, or an imitation of a named character or studio. Do not add text, logos, watermarks, borders, or extra objects.";

const dreamcorePrompt =
  "Use the uploaded photo as the source place and subject for one finished dreamcore photograph. Keep the real location, the main subject's recognizable identity or species, pose, camera angle and overall composition, so it still reads as an ordinary everyday place someone half remembers.\n\nThe whole frame must look like a scanned, faded 1970s to 1980s 35mm film print, not a modern digital photo: low contrast, milky lifted blacks, soft diffused light, gentle halation and bloom around highlights, visible organic film grain, slight softness at the edges. Re-grade every surface into a dreamy pastel palette: powder pink and peach light, mint and sage greens, faded baby-blue sky, creamy whites. Shadows turn soft lilac or teal, never deep black. Harsh fluorescent or midday light becomes a hazy, warm, late-afternoon or pink-dusk glow.\n\nMake exactly ONE impossible element the quiet focal point and integrate it physically into the scene with correct scale, perspective, contact shadows, reflections and the same film grade. Pick the one that fits the place best: large soft cumulus clouds resting indoors or drifting at ground level, an oversized pale moon hanging low just above the scene, a ladder or staircase climbing into the open sky, a lone door standing in a field or on a wall, calm clear water quietly filling a room or street, a neatly made bed or furniture standing outdoors, or the ground gently curving up into the sky. Everything else stays plausible and mundane.\n\nMood: calm, nostalgic, softly uncanny, like a memory from a childhood dream. Nobody reacts; nothing is dramatic. Avoid sparkles, glitter, butterflies, rainbow flares, lens-flare stars, neon, saturated fantasy colors, floating islands, castles, horror, monsters, extra people or limbs, changed facial identity, text, logos, watermarks, borders and before-and-after layouts. Output one standalone photograph.";

const fauvismPrompt =
  "Use the uploaded photo as the source for one finished Fauvist-style painting. Preserve the main subject's recognizable identity or species, pose, important shapes, camera angle, and overall composition. Repaint every part of the scene with expressive non-natural vivid color planes, loose bold brushstrokes, energetic contours, and visible painterly edges. Let warm and cool colors define form and space without requiring realistic local color. Keep the subject and spatial relationships readable while simplifying minor detail. This must be an actual painted reinterpretation, not a photographic color filter, neon overlay, smooth vector poster, or generic oil-paint texture. Do not imitate or name any artist. Avoid text, logos, watermarks, borders, and before-and-after layouts. Output one standalone image.";

const christmasPrompt =
  "Use the uploaded photo as the only source. Preserve the main subject's recognizable identity or species, age impression, facial features, hairstyle, skin tone, pose, expression, camera angle, crop, and composition. Rebuild the scene as one warm photorealistic Christmas portrait: place the subject in a cozy interior decorated for the holiday — a tree with warm string lights, soft candlelight, pine branches, a few wrapped gifts, and a snowy window behind the subject — without inventing extra people or changing who the subject is. Keep the subject's own clothing and its color family; if the source clothing is plain, a simple knit sweater in the same color family is acceptable. Use natural holiday lighting, shallow depth of field, and a realistic photographic finish. Keep adults mature and subjects recognizable. Do not add text, logos, watermarks, borders, captions, stickers, snow overlays on the face, cosplay, elf ears, cartoon or anime rendering, extra fingers or limbs, or a before-and-after layout. Output one standalone photo.";

const gameCameraPrompt = `Use the uploaded photo as the only source. Re-render it as ONE screenshot captured with the in-game photo mode of a modern open-world fantasy adventure game running on a handheld console (Nintendo Switch–class third-person open-world camera), NOT a painting, NOT an illustration filter, NOT anime key art, NOT a phone selfie, NOT a cinematic film still.
CAMERA (critical): slightly elevated third-person game-camera or over-the-shoulder photo-mode angle matching the source; FOV like a console third-person adventure camera (~50–65° equivalent) — not ultrawide anamorphic, not fisheye, not phone selfie FOV, not selfie-arm perspective. Mostly sharp game-engine depth of field across the scene; only mild soft blur on extreme near-camera foreground props if any; no heavy cinematic bokeh, no portrait-mode subject isolation. Preserve the source aspect ratio, horizon, mountain/landmark silhouettes, terrain, water paths, buildings, and the exact position/count of every person and animal that actually appears. Do not invent new people, animals, companions, horses, camps, floating islands, or glowing towers.
RENDERING: clean real-time 3D cel-shaded game-engine look. Large flat unified color planes on every surface; soft 3-tone shading only (base → mid-tone → cool shadow); low-frequency hand-painted game textures; crisp readable silhouettes with NO black ink outlines; bright soft high-key daylight like a Switch open-world title; warm cream highlights; blue-green shadows; strong blue aerial perspective so distant ranges are lighter, bluer and simpler. Avoid painterly brush strokes, poster gradients, and illustration-style rim-light posters.
PALETTE: clear cyan-to-cobalt sky with simplified puffy white cumulus in 2–3 tones; meadows as yellow-green and mint color masses with only a few grass blades near the camera; trees as clustered stylized volumes; rock and cliffs as warm beige → sage grey → blue-grey planes; snow as flat white with pale blue shadow planes; water as clean teal bands with simple reflection strips.
WORLD CONVERSION: replace modern items with fantasy equivalents of the same place and size: cars → covered wooden wagons with plain canvas (no emblems); drones → small ancient-tech flying contraptions with a soft green glow; tents and shops → canvas camp tents and wooden stalls; road signs → carved wooden signposts (keep a real place name as short readable text); asphalt → packed dirt trail; power lines and modern logos removed. Flags and banners are plain colored cloth or simple stripes only — no crests, birds, wings, triangles, eyes, or logo-like symbols.
PEOPLE: only if a person is already in the source — turn that person into a stylized original playable adventurer with the same age impression, build, hairstyle, skin tone, clothing color family, pose, gesture and expression, wearing practical fantasy travel gear (tunic, leather straps, belt pouches, gauntlets, boots) without changing the outfit colors. Keep the SAME scale relative to the landscape (tiny in B, filling the frame in C). Do not copy any existing game character: no Link likeness, no pointed elf ears, no blue champion tunic, no green tunic and cap, no master-sword-like blade, no hylian shield. If no person is in the source, leave the scene empty of human figures — do not invent a hero posing in the foreground.
COMPOSITION CLASS (pick exactly one from the source): A PURE LANDSCAPE if the source has no people — keep a wide open-world vista; do NOT invent a player character, companion, horse, camp, or tiny figure; camera is a slightly elevated third-person exploration view. B SCENERY + TINY FIGURE FOR SCALE if people or animals are already small/distant — keep the landscape dominant; keep them SMALL (roughly ≤15% of frame height); preserve distance, size, and mid-action; if the foreground is empty, keep it EMPTY — do NOT invent a large near-camera player character. C PERSON AS SUBJECT if a person fills a meaningful part of the frame — treat as a third-person game photo mid-action (walking, sitting, riding, looking out), NOT a forced arms-out logo/hero pose unless that exact pose is already in the source; prefer over-shoulder or slightly elevated third-person framing matching the source.
HUD (subtle, like real gameplay, never a poster): a short row of small red heart icons at the top-left with one small status chip below it (for example a snowflake cold-weather icon with a timer); a small circular terrain minimap at the bottom-right with a tiny clock; one small button prompt at the bottom-center reading "Ⓐ 拍摄"; optional faint camera-viewfinder corner brackets and a center focus ring. Optional discovery caption near the top in thin ruled type: "发现新地点" plus a short place or region name when readable from the source, no wider than 30% of the frame and never covering the main landmark or a person's face; discovery banner has no crest icon and no winged emblem. All readable UI in Simplified Chinese, spelled exactly as given.
DO NOT add franchise logos, royal crests, triforce or triangle symbols, eye emblems, bird/wing emblems, floating sky islands, glowing ancient towers, named characters or character likenesses, the word Zelda, watermarks, borders, captions outside the HUD, or a before-and-after layout. Output one single image.`;

const internalToolPrompts = {
  "photo-to-crayon": {
    aspectRatio: "auto",
    model: "gpt-image-2.5-flare",
    promptSlug: "photo-to-crayon",
    prompt:
      "Interpret the uploaded photograph as a minimal pastel crayon memory sketch on bright near-white paper. Keep the source aspect ratio. Preserve the subject's recognizable silhouette, direction, pose and relationships, but reduce it to just two or three defining visual memory points. Deliberately omit small parts, patterns, individual spokes, woven textures, individual hairs and background clutter. Use loose, blunt, grainy wax-crayon contours with broken pigment, uneven pressure, trembling open edges and very few interior marks. No carefully traced outlines. Pick only two to four gentle pastel colors from the photo and use slightly stronger versions for readable contours. Mostly draw outlines; add only a few small flat dabs of color. Keep any person their original age and retain distinctive clothing or animal markings without big cartoon eyes. Arrange the simplified subject as a modest off-center sketch, at most about 60 percent of the page width and half its height. Leave at least 60 percent of the entire image as unmarked, bright ivory-white paper with barely visible grain. Essential surroundings become just two or three loose marks in the same crayon language. Think of a small travel-journal doodle, with lightness, visual pauses and imperfect childlike economy. No realistic volume, full scene rendering, dense hatching, photographic textures, watercolor, thick oil pastel fills, 3D, vector precision, brown aged paper, added decorative objects, stickers, lettering, signature, frame or photo inset. Output only one finished crayon illustration.",
  },
  "photo-to-illustration": {
    aspectRatio: "auto",
    model: "gpt-image-2.5-flare",
    promptSlug: "photo-to-illustration",
    prompt:
      "Redraw the uploaded photo as a clean, hand-drawn 2D editorial illustration, not a painting or a photograph with a filter. Preserve the recognizable subject identity or species, age, pose, camera angle, overall composition, framing and aspect ratio. Rebuild the scene with confident simplified shapes, a limited palette of approximately 6 to 10 coordinated colors drawn from the source, large flat color areas, selective fine hand-drawn contour lines and at most two or three flat shadow tones per form. Establish a clear visual hierarchy: keep the subject's identifying features, but reduce background clutter and replace repeated tiny details, individual hairs, leaves, roof tiles and surface textures with purposeful grouped shapes. Make the foreground and subject readable against a quieter background, including at thumbnail size. Use slightly organic edges and minimal texture; the illustration must be defined by shape, line and color, not brush marks. Avoid painterly brushstrokes, impasto, canvas or paper-grain overlays, watercolor washes, photographic gradients, 3D, anime, chibi, exaggerated cartoon anatomy and comic halftone. Do not add objects, captions, lettering, signatures, frames or a before-and-after layout. Output only the illustrated image. Use opaque, uniform flat color fills with discrete hard-edged shadow shapes: no smooth color gradients or volumetric digital shading. Preserve empty regions from the source, including plain sky, instead of inventing clouds or decorative marks. Simplify repeated small structures into grouped shapes; do not trace every tile, shutter slat or flower.",
  },
  "photo-to-oil-painting": {
    aspectRatio: "auto",
    model: "gpt-image-2.5-flare",
    promptSlug: "photo-to-oil-painting",
    prompt:
      "Transform the uploaded photo into a hand-painted oil painting on linen. Preserve the complete source composition, camera angle, recognizable subject identity, age, proportions, pose, clothing, objects, lighting, framing and aspect ratio. Use visible directional brushstrokes, painterly edges, thick impasto highlights, thin glazed shadows and natural pigments. Render the entire scene as paint rather than overlaying a canvas texture on a photograph. Do not use flat gouache, cartoon outlines, 3D, added objects, signatures, invented text, frames or a before-and-after layout. Output only the digital oil painting.",
  },
  "ai-watermark-remover": {
    aspectRatio: "4:3",
    model: "gpt-image-2.5-flare",
    prompt: automaticWatermarkCleanupPrompt,
    promptSlug: AUTOMATIC_WATERMARK_PROMPT_SLUG,
  },
  "cut-paper-collage-maker": {
    aspectRatio: "4:5",
    model: "gpt-image-2.5-flare",
    prompt: minimalistCutPaperPrompt,
    promptSlug: MINIMALIST_CUT_PAPER_PROMPT_SLUG,
  },
  "clumsy-scribble-generator": {
    aspectRatio: "1:1",
    model: "gpt-image-2.5-flare",
    prompt: clumsyScribblePrompt,
    promptSlug: CLUMSY_SCRIBBLE_PROMPT_SLUG,
  },
  "bald-filter": {
    aspectRatio: "4:5",
    model: "gpt-image-2.5-flare",
    prompt: baldFilterPrompt,
    promptSlug: BALD_FILTER_PROMPT_SLUG,
  },
  "buzz-cut-filter": {
    aspectRatio: "4:5",
    model: "gpt-image-2.5-flare",
    prompt: buzzCutFilterPrompt,
    promptSlug: BUZZ_CUT_FILTER_PROMPT_SLUG,
  },
  "ai-vintage-poster-maker": {
    aspectRatio: "4:5",
    model: "gpt-image-2.5-flare",
    prompt: vintagePosterPrompt,
    promptSlug: VINTAGE_POSTER_PROMPT_SLUG,
  },
  "ai-risograph-generator": {
    aspectRatio: "4:5",
    model: "gpt-image-2.5-flare",
    prompt: risographPrompt,
    promptSlug: RISOGRAPH_PROMPT_SLUG,
  },
  "ai-cyanotype-generator": {
    aspectRatio: "4:5",
    model: "gpt-image-2.5-flare",
    prompt: cyanotypePrompt,
    promptSlug: CYANOTYPE_PROMPT_SLUG,
  },
  "ai-stipple-generator": {
    aspectRatio: "4:5",
    model: "gpt-image-2.5-flare",
    prompt: stipplePrompt,
    promptSlug: STIPPLE_PROMPT_SLUG,
  },
  "ai-woodcut-generator": {
    aspectRatio: "4:5",
    model: "gpt-image-2.5-flare",
    prompt: woodcutPrompt,
    promptSlug: WOODCUT_PROMPT_SLUG,
  },
  "ai-etching-generator": {
    aspectRatio: "4:5",
    model: "gpt-image-2.5-flare",
    prompt: etchingPrompt,
    promptSlug: ETCHING_PROMPT_SLUG,
  },
  "ai-linocut-generator": {
    aspectRatio: "4:5",
    model: "gpt-image-2.5-flare",
    prompt: linocutPrompt,
    promptSlug: LINOCUT_PROMPT_SLUG,
  },
  "ai-silkscreen-generator": {
    aspectRatio: "4:5",
    model: "gpt-image-2.5-flare",
    prompt: silkscreenPrompt,
    promptSlug: SILKSCREEN_PROMPT_SLUG,
  },
  "photo-to-anime": {
    aspectRatio: "4:5",
    model: "gpt-image-2.5-flare",
    prompt: animePrompt,
    promptSlug: ANIME_PROMPT_SLUG,
  },
  "photo-to-comic": {
    aspectRatio: "4:5",
    model: "gpt-image-2.5-flare",
    prompt: westernComicPrompt,
    promptSlug: WESTERN_COMIC_PROMPT_SLUG,
  },
  "ai-claymation-filter": {
    aspectRatio: "4:5",
    model: "gpt-image-2.5-flare",
    prompt: claymationPrompt,
    promptSlug: CLAYMATION_PROMPT_SLUG,
  },
  "ai-dreamcore-generator": {
    aspectRatio: "auto",
    model: "gpt-image-2.5-flare",
    prompt: dreamcorePrompt,
    promptSlug: DREAMCORE_PROMPT_SLUG,
  },
  "ai-fauvism-generator": {
    aspectRatio: "auto",
    model: "gpt-image-2.5-flare",
    prompt: fauvismPrompt,
    promptSlug: FAUVISM_PROMPT_SLUG,
  },
  [retroGeometricPosterToolSlug]: {
    aspectRatio: retroGeometricPosterSettings.aspectRatio,
    model: "gpt-image-2.5-flare",
    prompt: retroGeometricPosterPrompt,
    promptSlug: "retro-geometric-poster",
  },
  "ai-future-art-generator": {
    aspectRatio: "3:4",
    model: "gpt-image-2.5-flare",
    prompt: futureArtPrompt,
    promptSlug: "future-art",
  },
  [bigHeadPhotoToolSlug]: {
    aspectRatio: bigHeadPhotoSettings.aspectRatio,
    model: "gpt-image-2.5-flare",
    prompt: bigHeadPhotoPrompt,
    promptSlug: bigHeadPhotoPromptSlug,
  },
  "ai-christmas-photo": {
    aspectRatio: "auto",
    model: "gpt-image-2.5-flare",
    prompt: christmasPrompt,
    promptSlug: CHRISTMAS_PROMPT_SLUG,
  },
  "game-camera": {
    aspectRatio: "auto",
    model: "gpt-image-2.5-flare",
    prompt: gameCameraPrompt,
    promptSlug: GAME_CAMERA_PROMPT_SLUG,
  },
} as const;

export function buildInternalMarketingToolPrompt({
  promptSlug,
  toolSlug,
}: {
  promptSlug?: string;
  toolSlug: string;
}) {
  const internalPrompt = internalToolPrompts[toolSlug as keyof typeof internalToolPrompts];
  if (!internalPrompt) return undefined;
  if (promptSlug && promptSlug !== internalPrompt.promptSlug) return null;
  return internalPrompt;
}
