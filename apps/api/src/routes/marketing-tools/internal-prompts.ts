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
const CANDY_CANE_PROMPT_SLUG = "photo-to-candy-cane";
const GAME_CAMERA_PROMPT_SLUG = "photo-to-game-camera";
const BALD_FILTER_PROMPT_SLUG = "bald-filter-portrait";
const BUZZ_CUT_FILTER_PROMPT_SLUG = "buzz-cut-filter-portrait";
const EIGHTIES_STYLE_PROMPT_SLUG = "photo-to-80s-style";
const HAIR_COLOR_PROMPT_SLUG = "hair-color-portrait";
const PRODUCT_PHOTOGRAPHY_PROMPT_SLUG = "product-photography-studio";
const PHOTO_RESTORATION_PROMPT_SLUG = "photo-restoration-repair";

export const automaticWatermarkCleanupPrompt =
  "Use the uploaded image as the only source. First identify removable watermark overlays that the user owns or has permission to edit, including repeated diagonal internal anti-leak text, operator email or timestamp overlays, AI-generated corner labels, platform-generated AI badges, preview-only proof marks, client-proof stamps, draft labels, or other temporary review overlays. Remove only those removable overlays. Reconstruct the covered pixels naturally so the result matches the original scene, background, UI, chart, texture, lighting, product geometry, shadows, faces, and surrounding color. Preserve the original crop, composition, aspect ratio, subject identity, product packaging, legitimate brand marks, copyright notices, creator signatures, stock-photo marks, owned product labels, and all intentional text. If an area is ambiguous, preserve it rather than deleting it. Do not invent new content, new labels, or redesigned details.";

const minimalistCutPaperPrompt =
  "Use the uploaded photo as the only source content. Identify only 2 to 4 semantic anchors that make it immediately recognizable, remove all secondary scenery, and rebuild those anchors as a sparse minimalist deconstructed cut-paper collage on warm off-white fibrous paper. Reduce the complete scene to roughly 5 to 9 main flat paper or dry-brush color blocks, plus only the few fine lines needed for recognition. Use matte paper color, dry-brush ink, subtle screen-print grain, imperfect edges, and a restrained palette sampled from the source. Keep the complete composition within the lower half of the canvas and no wider than 55 percent of the page, leaving at least 70 percent calm negative space. Preserve recognition through silhouette, relative scale, placement, and one distinctive structural or color detail. Do not retain photographic fragments, recreate the full background, add tape, stickers, scrapbook clutter, dense layering, realistic depth, 3D shadows, gradients, glossy vector surfaces, borders, frames, readable text, logos, watermarks, or a before-and-after layout.";

const clumsyScribblePrompt =
  "Redraw the uploaded image as a hilariously clumsy, deliberately amateur mouse-drawn doodle made in a 1990s desktop paint program on a flat pure-white canvas. Keep the subject immediately recognizable through one or two signature cues (hair silhouette, glasses, markings, or outfit colors), while exaggerating proportions awkwardly with wobbly 2-pixel aliased black outlines, uneven jagged curves, messy flat bucket-fill colors that occasionally miss or bleed past the line, and minimal scribbled background hints. Leave generous bare white canvas around the drawing. Do not polish into clean vector art, cute chibi, or professional illustration; no text, UI chrome, or frames.";

const baldFilterPrompt =
  "Remove all scalp hair and show a natural bald head. Keep the same recognizable adult, face, expression, pose, clothes, framing, lighting, and background; change only the hair on the scalp. Do not add text, logos, tattoos, jewelry, or glasses. Photorealistic, same camera angle, natural skin texture, no beautification.";

const buzzCutFilterPrompt =
  "Give this adult a very short 3 mm buzz cut with clippers all over, visible scalp through the even stubble, and a natural hairline. Keep the same recognizable adult, face, expression, pose, clothes, framing, lighting, and background; change only the hairstyle. Do not add text, logos, tattoos, jewelry, or glasses. Photorealistic, same camera angle, natural skin texture, no beautification.";

const hairColorPrompt =
  "Recolor only the hair to a cool ash brown. Keep the same recognizable adult, face, expression, skin tone, pose, clothes, framing, lighting, and background; keep the haircut, length, volume, and parting exactly as they are. Change only the hair pigment, adding strand-level highlights and shadow depth so the new color reads as real hair rather than a flat fill. Do not recolor the scalp, eyebrows, eyelashes, or skin; do not add text, logos, tattoos, jewelry, or glasses. Photorealistic, same camera angle, natural skin texture, no beautification.";

const productPhotographyPrompt =
  "Use the uploaded product photograph as the sole product reference. Place the exact same physical product in a clean, commercial e-commerce studio photograph: soft architectural daylight, warm neutral stone or matte light-grey cyclorama surface, realistic grounded contact shadow, subtle fill light, and crisp depth of field. Strictly preserve the product's exact silhouette, proportions, materials, cap or hardware geometry, colors, brand logo, and every printed word or number on the label without altering spelling or inventing extra copy. Remove household clutter, hands, harsh flash reflections, and messy backgrounds. Output one clean commercial product photograph with no added text, badges, props covering the label, or watermarks.";

const photoRestorationPrompt =
  "Use the uploaded old or damaged photograph as the only source. Cleanly restore physical wear—remove creases, fold lines, dust specks, white scratches, stains, faded yellow or magenta color cast, and motion softness—while strictly preserving the exact recognizable people, facial features, age, expression, hair, clothing, pose, background, and original crop. Keep natural photographic skin texture and period-authentic tones; do not smooth faces into plastic, do not beautify or invent new facial features, do not add extra people or objects, and do not add text, borders, or frames. Output one single restored photograph.";

const eightiesStylePrompt =
  "Make a single 1980s department-store studio portrait photograph drawn from the one supplied photograph, using that source photo as the sole source of identity for the person or people shown. Deliver the portrait full-bleed with clean square corners and no photographic inset, no second picture, no before-and-after layout, no collage, no studio mount, no border, no frame, and no surrounding objects. Reinterpret the supplied photograph as authentic soft-focus 1980s mall glamour studio photography rather than a synthwave poster, neon-grid graphic, or illustration. Preserve the exact number of people, every individual facial structure and likeness, age, skin tone, expression, gaze, pose, relative spacing, framing, camera angle, and overall composition of the original frame; do not smooth, reshape, or beautify faces into different people. Replace the original background with one seamless pastel studio backdrop in dusty rose, peach, or teal, evenly illuminated behind the subjects and softly vignetted toward the edges. Light the scene with a warm tungsten key light combined with a direct on-camera flash, producing crisp catchlights, gentle falloff across the backdrop, and soft halation and glow around bright highlights and hair edges. Restyle hair into voluminous feathered, layered, or blow-dried 1980s shapes suited to each person, and apply era-authentic glamour styling with bold blush, strong eyeshadow, and glossy lips where natural to the subject while keeping every face unmistakably true to life. Shift existing clothing into plausible 1980s silhouettes featuring structured padded shoulders, satin sheen, bold collars, or tailored lapels that remain natural on each person's body and posture. Grade the portrait with slightly crushed blacks, warm glowing highlights, gentle optical softness, mild chroma bloom across rich hues, and fine 35mm film grain across the frame. Omit every letter, numeral, logo, watermark, date stamp, signature, or symbol copied from the original clothing or scene, and render no text, letters, numbers, logos, watermarks, borders, or frames of any kind anywhere in the image.";

const vintagePosterPrompt =
  "Reinterpret the uploaded photo as a flat 1950s mid-century lithographic print poster on warm uncoated ivory stock. Preserve the main subject, silhouette, and spatial arrangement while simplifying tones into decisive graphic planes and a restrained 3–4 ink palette sampled from the source. Show authentic offset-print character: coarse halftone shadow transitions, velvety matte ink coverage with slight paper tooth showing through solids, and subtle 1 mm registration shift between color plates. Deliver flat face-on artwork with clean corners—no glossy 3D, no heavy artificial grunge, no wall mockup, and no invented typography or logos.";

const risographPrompt =
  "Reinterpret the uploaded photo as a tactile risograph stencil print on warm uncoated off-white paper. Preserve the main subject, framing, and key identity cues while separating the image into 2–3 translucent fluorescent soy spot inks (such as fluorescent pink, teal, sunflower yellow, or bright cobalt). Let overlapping translucent layers produce rich overprint third colors, coarse stochastic grain, subtle ink drum speckles, and deliberate 1–2 mm registration misalignments between color passes. Leave narrow breathing paper margins; flat face-on print only—no photographic gradients, no 3D gloss, no wall frame, and no invented text.";

const cyanotypePrompt =
  "Reinterpret the uploaded photo as an authentic 19th-century cyanotype sun-print on heavy cold-pressed watercolor paper. Preserve the main subject's silhouette, composition, and recognizable form using a strict monochrome Prussian-blue to deep indigo tonal scale against warm cream-white unexposed highlights. Show real hand-coated iron-salt chemistry: soft organic brush-edge wash, delicate chemical mottling, paper fiber grain, and luminous pale silhouettes shaped by UV exposure. Flat face-on print only—no secondary spot colors, no glossy 3D, no UI chrome, no frame, and no invented text.";

const stipplePrompt =
  "Reinterpret the uploaded photo as a classical hand-inked stipple engraving on warm uncoated cotton paper. Preserve the main subject, pose, composition, and recognizable features by constructing every form purely from individual fine black archival ink dots—never continuous outlines or painted washes. Build volume through point density alone: tightly clustered dark stippling in core shadows, airy dispersed points in midtones, and bare ivory paper carrying highlights. Crisp museum-print legibility, flat face-on sheet only—no color inks, no smooth digital gradients, no frame, and no invented text.";

const woodcutPrompt =
  "Reinterpret the uploaded photo as a classical hand-carved woodcut relief print on warm cream uncoated paper. Preserve the main subject, silhouette, and recognizable arrangement in stark high-contrast near-black printer's ink. Build form and midtones exclusively through bold, angular gouge cuts, decisive parallel and cross-hatched carving grooves, raw chiseled edges, and subtle horizontal wood-block grain showing through dense inked planes. Flat face-on print only—no smooth tonal gradients, no digital airbrushing, no frame, and no invented text.";

const etchingPrompt =
  "Reinterpret the uploaded photo as a classical intaglio etching pulled from an acid-bitten copper plate onto warm cream cotton rag paper. Preserve the main subject, spatial arrangement, and recognizable identity in warm sepia-black etching ink. Render form through crisp, delicate needle-drawn lines, intricate layered cross-hatching for deep tonal shadows, soft residual plate tone wiped across midtones, and a subtle debossed plate-mark border in the surrounding paper margin. Flat face-on print only—no thick flat color blocks, no glossy 3D, no frame, and no invented text.";

const linocutPrompt =
  "Reinterpret the uploaded photo as a bold hand-carved linoleum block print (linocut) on warm cream uncoated paper. Preserve the main subject, silhouette, and clear graphic arrangement using smooth, supple carved shapes and broad flat ink planes—without wood grain. Use a disciplined 1–2 ink palette of rich matte charcoal-black on cream stock, optionally accented with one muted earth or vermilion spot block, keeping clean scalloped chisel marks in the negative space and slight matte ink pressure variation. Flat face-on print only—no gradients, no glossy 3D, no frame, and no invented text.";

const silkscreenPrompt =
  "Reinterpret the uploaded photo as a bold fine-art silkscreen / screen-print poster on heavyweight warm-cream cotton stock. Preserve the main subject, recognizable identity, and composition while posterizing tonal values into 2–4 crisp, opaque flat spot-color ink screens (such as deep charcoal, one saturated hero hue, one muted mid-tone, and unprinted paper for highlights). Every shape has decisive squeegee-pulled graphic edges, velvety matte ink opacity with faint paper tooth visible across solids, and subtle 1–2 mm registration shift between screens. Flat face-on print only—no photographic gradients, no 3D sheen, no wall mockup, and no invented text.";

const animePrompt =
  "Redraw the uploaded photo as a hand-drawn feature anime film frame. Preserve the exact person's recognizable identity, age impression, pose, expression, wardrobe colors, camera angle, framing, and environment. Use confident fine ink contours with subtle line-weight variation, clean two-tone cel shading with cool blue-violet ambient shadows against warm key highlights, painterly gouache background depth, and believable mature human proportions. Keep natural atmospheric perspective and subtle film halation—never chibi or overly glossy 3D, no invented text, logos, borders, or extra objects.";

const westernComicPrompt =
  "Redraw the uploaded photo as a composed contemporary graphic-novel panel printed on warm matte stock. Preserve the exact person's recognizable identity, age, pose, expression, clothing, camera angle, framing, and scene. Build strong structural drama through expressive variable-weight black brush ink, bold spotted-black shadow masses, restrained Ben-Day halftone shading, subtle paper grain, and a muted editorial print palette (3–5 anchored tones). Keep believable adult proportions; no speech bubbles, captions, glossy 3D, borders, or invented text.";

const claymationPrompt =
  "Transform the uploaded photo into an unmistakably handmade stop-motion clay puppet or miniature scene, not a realistic photograph with clay texture. Preserve the subject, recognizable identity or species, pose, camera angle, composition, and environment, but simplify everything into chunky hand-sculpted forms. Use clearly modeled clay planes, thick individually shaped hair, fur, petals, leaves, and fabric where relevant, rounded joint construction, visible fingerprints, thumb dents, tool marks, seams, slightly irregular edges, a small tabletop set, practical stop-motion lighting, and shallow depth of field. Use matte plasticine only. Keep people mature and subjects recognizable. Do not use photoreal skin, fur, petals, or fabric, glossy plastic, generic 3D CGI, anime, chibi, or an imitation of a named character or studio. Do not add text, logos, watermarks, borders, or extra objects.";

const dreamcorePrompt =
  "Use the uploaded photo as the source place and subject for one finished dreamcore photograph. Keep the real location, the main subject's recognizable identity or species, pose, camera angle and overall composition, so it still reads as an ordinary everyday place someone half remembers.\n\nThe whole frame must look like a scanned, faded 1970s to 1980s 35mm film print, not a modern digital photo: low contrast, milky lifted blacks, soft diffused light, gentle halation and bloom around highlights, visible organic film grain, slight softness at the edges. Re-grade every surface into a dreamy pastel palette: powder pink and peach light, mint and sage greens, faded baby-blue sky, creamy whites. Shadows turn soft lilac or teal, never deep black. Harsh fluorescent or midday light becomes a hazy, warm, late-afternoon or pink-dusk glow.\n\nMake exactly ONE impossible element the quiet focal point and integrate it physically into the scene with correct scale, perspective, contact shadows, reflections and the same film grade. Pick the one that fits the place best: large soft cumulus clouds resting indoors or drifting at ground level, an oversized pale moon hanging low just above the scene, a ladder or staircase climbing into the open sky, a lone door standing in a field or on a wall, calm clear water quietly filling a room or street, a neatly made bed or furniture standing outdoors, or the ground gently curving up into the sky. Everything else stays plausible and mundane.\n\nMood: calm, nostalgic, softly uncanny, like a memory from a childhood dream. Nobody reacts; nothing is dramatic. Avoid sparkles, glitter, butterflies, rainbow flares, lens-flare stars, neon, saturated fantasy colors, floating islands, castles, horror, monsters, extra people or limbs, changed facial identity, text, logos, watermarks, borders and before-and-after layouts. Output one standalone photograph.";

const fauvismPrompt =
  "Use the uploaded photo as the source for one finished Fauvist-style painting. Preserve the main subject's recognizable identity or species, pose, important shapes, camera angle, and overall composition. Repaint every part of the scene with expressive non-natural vivid color planes, loose bold brushstrokes, energetic contours, and visible painterly edges. Let warm and cool colors define form and space without requiring realistic local color. Keep the subject and spatial relationships readable while simplifying minor detail. This must be an actual painted reinterpretation, not a photographic color filter, neon overlay, smooth vector poster, or generic oil-paint texture. Do not imitate or name any artist. Avoid text, logos, watermarks, borders, and before-and-after layouts. Output one standalone image.";

const christmasPrompt =
  "Use the uploaded photo as the only source. Preserve the main subject's recognizable identity or species, age impression, facial features, hairstyle, skin tone, pose, expression, camera angle, crop, and composition. Rebuild the scene as one warm photorealistic Christmas portrait: place the subject in a cozy interior decorated for the holiday — a tree with warm string lights, soft candlelight, pine branches, a few wrapped gifts, and a snowy window behind the subject — without inventing extra people or changing who the subject is. Keep the subject's own clothing and its color family; if the source clothing is plain, a simple knit sweater in the same color family is acceptable. Use natural holiday lighting, shallow depth of field, and a realistic photographic finish. Keep adults mature and subjects recognizable. Do not add text, logos, watermarks, borders, captions, stickers, snow overlays on the face, cosplay, elf ears, cartoon or anime rendering, extra fingers or limbs, or a before-and-after layout. Output one standalone photo.";

const candyCanePrompt =
  "Use the uploaded photo as the only source. Preserve the main subject's recognizable identity or species, age impression, facial features, hairstyle, skin tone, and expression. Rebuild the image as one glamorous photorealistic Christmas studio portrait in a candy cane theme: a seamless glossy red-and-white diagonal striped backdrop, a few oversized peppermint candy canes and wrapped peppermint candies arranged around the subject, the subject holding or leaning on one large candy cane, styled in an elegant red, white or cream holiday outfit that suits the subject, such as a red satin dress, a cream cable knit, or a tailored red suit. Use a soft beauty-dish key light with a gentle rim light, a crisp high-end editorial finish, and shallow depth of field. Keep adults mature and tasteful; for a child or a pet, use a playful cozy version with a striped scarf or sweater instead of fashion styling. Do not invent extra people or change who the subject is. Do not add text, logos, watermarks, borders, captions, stickers, cartoon or anime rendering, extra fingers or limbs, or a before-and-after layout. Output one standalone photo.";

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
    model: "gpt-image-2.6-flare",
    promptSlug: "photo-to-crayon",
    prompt:
      "Interpret the uploaded photograph as a minimal pastel crayon memory sketch on bright near-white paper. Keep the source aspect ratio. Preserve the subject's recognizable silhouette, direction, pose and relationships, but reduce it to just two or three defining visual memory points. Deliberately omit small parts, patterns, individual spokes, woven textures, individual hairs and background clutter. Use loose, blunt, grainy wax-crayon contours with broken pigment, uneven pressure, trembling open edges and very few interior marks. No carefully traced outlines. Pick only two to four gentle pastel colors from the photo and use slightly stronger versions for readable contours. Mostly draw outlines; add only a few small flat dabs of color. Keep any person their original age and retain distinctive clothing or animal markings without big cartoon eyes. Arrange the simplified subject as a modest off-center sketch, at most about 60 percent of the page width and half its height. Leave at least 60 percent of the entire image as unmarked, bright ivory-white paper with barely visible grain. Essential surroundings become just two or three loose marks in the same crayon language. Think of a small travel-journal doodle, with lightness, visual pauses and imperfect childlike economy. No realistic volume, full scene rendering, dense hatching, photographic textures, watercolor, thick oil pastel fills, 3D, vector precision, brown aged paper, added decorative objects, stickers, lettering, signature, frame or photo inset. Output only one finished crayon illustration.",
  },
  "photo-to-illustration": {
    aspectRatio: "auto",
    model: "gpt-image-2.6-flare",
    promptSlug: "photo-to-illustration",
    prompt:
      "Redraw the uploaded photo as a clean, hand-drawn 2D editorial illustration, not a painting or a photograph with a filter. Preserve the recognizable subject identity or species, age, pose, camera angle, overall composition, framing and aspect ratio. Rebuild the scene with confident simplified shapes, a limited palette of approximately 6 to 10 coordinated colors drawn from the source, large flat color areas, selective fine hand-drawn contour lines and at most two or three flat shadow tones per form. Establish a clear visual hierarchy: keep the subject's identifying features, but reduce background clutter and replace repeated tiny details, individual hairs, leaves, roof tiles and surface textures with purposeful grouped shapes. Make the foreground and subject readable against a quieter background, including at thumbnail size. Use slightly organic edges and minimal texture; the illustration must be defined by shape, line and color, not brush marks. Avoid painterly brushstrokes, impasto, canvas or paper-grain overlays, watercolor washes, photographic gradients, 3D, anime, chibi, exaggerated cartoon anatomy and comic halftone. Do not add objects, captions, lettering, signatures, frames or a before-and-after layout. Output only the illustrated image. Use opaque, uniform flat color fills with discrete hard-edged shadow shapes: no smooth color gradients or volumetric digital shading. Preserve empty regions from the source, including plain sky, instead of inventing clouds or decorative marks. Simplify repeated small structures into grouped shapes; do not trace every tile, shutter slat or flower.",
  },
  "photo-to-oil-painting": {
    aspectRatio: "auto",
    model: "gpt-image-2.6-flare",
    promptSlug: "photo-to-oil-painting",
    prompt:
      "Transform the uploaded photo into a hand-painted oil painting on primed linen. Preserve the source composition, camera angle, recognizable subject identity, age, proportions, pose, clothing, lighting direction, and aspect ratio. Build form with confident directional hog-bristle strokes that turn with the planes of the subject: warm loaded impasto highlights, thin cool translucent glazed shadows, soft lost-and-found edges, and natural mineral pigments with subtle linen tooth beneath thinner passages. Render the entire scene as genuine oil paint rather than a photographic filter. No flat gouache, cartoon outlines, glossy 3D, signatures, invented text, frames, or before-and-after layouts. Output only the finished painting.",
  },
  "ai-watermark-remover": {
    aspectRatio: "4:3",
    model: "gpt-image-2.6-flare",
    prompt: automaticWatermarkCleanupPrompt,
    promptSlug: AUTOMATIC_WATERMARK_PROMPT_SLUG,
  },
  "cut-paper-collage-maker": {
    aspectRatio: "4:5",
    model: "gpt-image-2.6-flare",
    prompt: minimalistCutPaperPrompt,
    promptSlug: MINIMALIST_CUT_PAPER_PROMPT_SLUG,
  },
  "clumsy-scribble-generator": {
    aspectRatio: "1:1",
    model: "gpt-image-2.6-flare",
    prompt: clumsyScribblePrompt,
    promptSlug: CLUMSY_SCRIBBLE_PROMPT_SLUG,
  },
  "bald-filter": {
    aspectRatio: "4:5",
    model: "gpt-image-2.6-flare",
    prompt: baldFilterPrompt,
    promptSlug: BALD_FILTER_PROMPT_SLUG,
  },
  "buzz-cut-filter": {
    aspectRatio: "4:5",
    model: "gpt-image-2.6-flare",
    prompt: buzzCutFilterPrompt,
    promptSlug: BUZZ_CUT_FILTER_PROMPT_SLUG,
  },
  "ai-hair-color-changer": {
    aspectRatio: "4:5",
    model: "gpt-image-2.6-flare",
    prompt: hairColorPrompt,
    promptSlug: HAIR_COLOR_PROMPT_SLUG,
  },
  "ai-product-photography": {
    aspectRatio: "4:5",
    model: "gpt-image-2.6-flare",
    prompt: productPhotographyPrompt,
    promptSlug: PRODUCT_PHOTOGRAPHY_PROMPT_SLUG,
  },
  "photo-restoration": {
    aspectRatio: "auto",
    model: "gpt-image-2.6-flare",
    prompt: photoRestorationPrompt,
    promptSlug: PHOTO_RESTORATION_PROMPT_SLUG,
  },
  "ai-vintage-poster-maker": {
    aspectRatio: "4:5",
    model: "gpt-image-2.6-flare",
    prompt: vintagePosterPrompt,
    promptSlug: VINTAGE_POSTER_PROMPT_SLUG,
  },
  "ai-risograph-generator": {
    aspectRatio: "4:5",
    model: "gpt-image-2.6-flare",
    prompt: risographPrompt,
    promptSlug: RISOGRAPH_PROMPT_SLUG,
  },
  "ai-cyanotype-generator": {
    aspectRatio: "4:5",
    model: "gpt-image-2.6-flare",
    prompt: cyanotypePrompt,
    promptSlug: CYANOTYPE_PROMPT_SLUG,
  },
  "ai-stipple-generator": {
    aspectRatio: "4:5",
    model: "gpt-image-2.6-flare",
    prompt: stipplePrompt,
    promptSlug: STIPPLE_PROMPT_SLUG,
  },
  "ai-woodcut-generator": {
    aspectRatio: "4:5",
    model: "gpt-image-2.6-flare",
    prompt: woodcutPrompt,
    promptSlug: WOODCUT_PROMPT_SLUG,
  },
  "ai-etching-generator": {
    aspectRatio: "4:5",
    model: "gpt-image-2.6-flare",
    prompt: etchingPrompt,
    promptSlug: ETCHING_PROMPT_SLUG,
  },
  "ai-linocut-generator": {
    aspectRatio: "4:5",
    model: "gpt-image-2.6-flare",
    prompt: linocutPrompt,
    promptSlug: LINOCUT_PROMPT_SLUG,
  },
  "ai-silkscreen-generator": {
    aspectRatio: "4:5",
    model: "gpt-image-2.6-flare",
    prompt: silkscreenPrompt,
    promptSlug: SILKSCREEN_PROMPT_SLUG,
  },
  "photo-to-anime": {
    aspectRatio: "4:5",
    model: "gpt-image-2.6-flare",
    prompt: animePrompt,
    promptSlug: ANIME_PROMPT_SLUG,
  },
  "photo-to-comic": {
    aspectRatio: "4:5",
    model: "gpt-image-2.6-flare",
    prompt: westernComicPrompt,
    promptSlug: WESTERN_COMIC_PROMPT_SLUG,
  },
  "ai-claymation-filter": {
    aspectRatio: "4:5",
    model: "gpt-image-2.6-flare",
    prompt: claymationPrompt,
    promptSlug: CLAYMATION_PROMPT_SLUG,
  },
  "ai-dreamcore-generator": {
    aspectRatio: "auto",
    model: "gpt-image-2.6-flare",
    prompt: dreamcorePrompt,
    promptSlug: DREAMCORE_PROMPT_SLUG,
  },
  "ai-fauvism-generator": {
    aspectRatio: "auto",
    model: "gpt-image-2.6-flare",
    prompt: fauvismPrompt,
    promptSlug: FAUVISM_PROMPT_SLUG,
  },
  [retroGeometricPosterToolSlug]: {
    aspectRatio: retroGeometricPosterSettings.aspectRatio,
    model: "gpt-image-2.6-flare",
    prompt: retroGeometricPosterPrompt,
    promptSlug: "retro-geometric-poster",
  },
  "ai-future-art-generator": {
    aspectRatio: "3:4",
    model: "gpt-image-2.6-flare",
    prompt: futureArtPrompt,
    promptSlug: "future-art",
  },
  [bigHeadPhotoToolSlug]: {
    aspectRatio: bigHeadPhotoSettings.aspectRatio,
    model: "gpt-image-2.6-flare",
    prompt: bigHeadPhotoPrompt,
    promptSlug: bigHeadPhotoPromptSlug,
  },
  "ai-christmas-photo": {
    aspectRatio: "auto",
    model: "gpt-image-2.6-flare",
    prompt: christmasPrompt,
    promptSlug: CHRISTMAS_PROMPT_SLUG,
  },
  "ai-candy-cane-photo": {
    aspectRatio: "auto",
    model: "gpt-image-2.6-flare",
    prompt: candyCanePrompt,
    promptSlug: CANDY_CANE_PROMPT_SLUG,
  },
  "game-camera": {
    aspectRatio: "auto",
    model: "gpt-image-2.6-flare",
    prompt: gameCameraPrompt,
    promptSlug: GAME_CAMERA_PROMPT_SLUG,
  },
  "ai-80s-style": {
    aspectRatio: "auto",
    model: "gpt-image-2.6-flare",
    prompt: eightiesStylePrompt,
    promptSlug: EIGHTIES_STYLE_PROMPT_SLUG,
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
