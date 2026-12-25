import type { AgentEffectSkillId } from "@repo/shared";

const artwork = `Deliver one finished flat full-bleed poster, edge to edge. No frame, wall mockup, contact sheet, watermark or before/after panel. Follow the brief for subject, format and language. If a reference is supplied, keep its recognizable subject, likeness, pose and defining details while rebuilding the layout. Otherwise create a subject from the brief. Render supplied copy exactly, maintaining its script and hierarchy. Omit extra copy, invented dates, signatures, logos and sponsor marks. If no wording is supplied, let the image carry the composition. Keep requested type legible, respecting requests for text-free artwork.`;

const directions = {
  "retro-duotone-print": `Design a vintage two-ink gig or film print. Separate a tightly cropped photographic subject into a dense key ink and one contrasting spot ink, e.g. carbon black on vermilion or deep blue on warm white with red type. Let bare paper supply highlights. Crush shadows into connected silhouettes and resolve midtones into visible round halftone dots. Use slight dry ink dropout and offset registration only along selected edges. Lock oversized condensed lettering behind or against the silhouette. Avoid smooth gradient maps, sepia nostalgia and vector cartoon outlines.`,
  "swiss-experimental-grid": `Construct an asymmetric Swiss editorial poster on warm white with a precise six-column grid, fine rules and substantial untouched space. Crop the monochrome subject into two or three offset fragments anchored to column lines. Set a bold neo-grotesque headline on staggered baselines. Split it at a natural reading break, with any small information aligned to one narrow column. Use just one signal accent, such as vermilion or ultramarine, to connect image and type. Break the grid once deliberately. Avoid random glitch scatter, centered templates and decorative fake data.`,
  "afro-boho-pattern": `Make a contemporary African graphic collage around a crisply cut, high-contrast photographic subject. Keep facial features and visible skin clear of pattern. Set one saturated paper ground, such as crimson or turquoise, against a warm ochre shape. Build rhythm with one original family of textile-inspired hand-printed stepped diamonds, stripes or arcs in two scales, cut to the silhouette or clothing and echoed in the negative space. Keep one quiet area for bold display lettering. Preserve the subject's identity and attire. Avoid stereotyped props, invented ceremonial symbols, generic wallpaper and a uniform pattern overlay.`,
  "liquid-glassmorphism": `Photograph the subject through a bank of fluted optical glass. Use parallel cylindrical ribs with narrow alternating highlights, stretched slivers and repeating local displacement across the silhouette. Let the distortion taper into a sharply focused clear window over a key feature such as one eye or a product mark. Use directional grazing light and a strong warm/cool color separation or deep monochrome. Place any type sharply on the front plane, unaffected by refraction. Avoid frosted UI panels, floating cards, opaque stripes, blanket blur, extra eyes or duplicate faces.`,
} as const satisfies Partial<Record<AgentEffectSkillId, string>>;

export function posterRecipe(id: AgentEffectSkillId) {
  if (!Object.hasOwn(directions, id)) return undefined;
  return {
    aspectRatio: "3:4",
    model: "gpt-image-2.6-flare",
    promptSlug: id,
    prompt: [artwork, directions[id as keyof typeof directions]].join("\n\n"),
  } as const;
}
