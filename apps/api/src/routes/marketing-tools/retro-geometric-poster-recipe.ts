export const retroGeometricPosterToolSlug = "retro-geometric-poster-maker";
export const retroGeometricPosterMetadata = { imageComposition: "retro_geometric_poster" } as const;

export const retroGeometricPosterSettings = {
  aspectRatio: "3:4",
  imageSize: "1K",
  quality: "medium",
  numberOfImages: 1,
} as const;

export const retroGeometricPosterPrompt = `Make a single portrait 3:4 print on warm ivory stock from the one supplied photograph. Divide the sheet horizontally at its exact midpoint. Both halves belong to the same scene. Deliver the print face on, with clean square corners and no frame, mockup or surrounding objects.

Top half: reproduce the original photograph faithfully. Scale it uniformly to fit completely inside the upper half, center it, and leave the warm neutral paper visible wherever the aspect ratios differ. Keep every edge of the source, its original colors, perspective, subject, and background. Do not crop, stretch, retouch, stylize, extend or paint over the photograph.

Bottom half: reinterpret the particular scene below the photograph as a midcentury modern editorial illustration. Pick the feature that makes this photograph recognizable. Look past the surface detail: choose a dominant contour and a secondary rhythm from the scene. Give the dominant silhouette weight on the RIGHT. Reinterpret its structure with broad planes, large curved overlaps and open fan segments; simplify the rest into suggestive fragments. An architectural arc can echo a wheel, roof or shoreline; a few fine drafting lines may continue an actual axis or tangent. Never trace the photograph edge for edge. Work like a 1950s editorial printmaker: choose five inks from the photograph and let flat translucent layers mingle into darker, unexpected intersection colors. Counterbalance one dense ink passage with an unprinted expanse; retain the gentle tooth of uncoated paper. Omit every letter, logo, numeral and symbol copied from the photographed scene in this illustrated panel. Reduce street signs, packaging and other printed surfaces to blank color shapes. Preserve those details untouched in the photograph above.

Keep the LEFT of the illustration quieter. Invent two English words that evoke how this particular scene feels: its light, sound, temperature or movement. Avoid using a place name, product category, slogan or literal description. Set exactly one word on each of two stacked lines, flush left in an elegant high-contrast editorial serif with delicate hairline strokes, finely tapered serifs and moderate weight. Keep the title airy and subordinate to the silhouette. Print the first word in the darkest ink and the second in an accent ink. Below the title in the lower-left area, place exactly FIVE small filled circular swatches in a single vertical column, identical in diameter and evenly spaced. Each swatch shows one of the five source-derived inks. The title and swatches must stay inside the lower half and clear of the illustration's main silhouette. Add no other lettering, captions, numbering, labels, logos, signatures, watermarks or printer's marks.`;
