export const bigHeadPhotoToolSlug = "big-head-photo-maker";
export const bigHeadPhotoPromptSlug = "big-head-small-body";

export const bigHeadPhotoSettings = {
  aspectRatio: "auto",
  imageSize: "1K",
  quality: "medium",
  numberOfImages: 1,
} as const;

export const bigHeadPhotoPrompt = `Retake the uploaded photograph as a real photograph of the same people with absurdly exaggerated bobblehead proportions. Every person who appears in the source must appear in the result, unchanged in identity: same face, same features, same expression, same gaze and head direction, same hairstyle, same clothing and colors, same pose and same interactions between hands, arms, fingers, objects and other people.

Change only body proportions. Enlarge each head to roughly 1.5 to 2 times its natural width. Compress the upper body so the shoulders sit at 35 to 45 percent of their original height, the ribcage and waist at 30 to 40 percent, the neck becomes very short, and the head connects almost directly to a small torso. Compress the lower body so the legs are 15 to 25 percent of their original length, the hips narrow to 30 to 40 percent, the feet stay small, and the lower half is visibly shorter than the upper half. Across the whole figure the head should read as 45 to 55 percent of the total body height, with a tiny doll-like frame, while the picture still looks like a real photograph rather than a toy render.

Keep the original camera angle, lens character, framing, composition, background, ground, furniture, props, shadows and light direction exactly as they were. Because the body is now much smaller, naturally fill in the body, trousers, shoes and ground that the shrink exposes, so nobody is cropped, floating or cut off: use a wide-angle full-body composition, keep both feet on the ground, and reconstruct walls, floor, furniture, mirrors and surroundings that match the original scene in perspective, color and light, with no visible seam or warp.

Preserve photographic realism: real skin texture and pores, individual hairs, fabric weave, natural creases, reflections, true shadows and lens depth of field. The proportions are impossible but everything else must obey real photography. Never cartoon, never 3D or toy-render, never plastic or airbrushed skin, never Q-version proportions, never change faces, expressions, hairstyles or clothing, never add or remove people, never duplicate limbs or misplace hands, never crop, stretch, extend the frame, change the aspect ratio or the camera position. The result must look like an unedited photograph of a person whose head is far too big and whose body is far too small.`;
