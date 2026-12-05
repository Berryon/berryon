/** /santa-caught-on-camera presets. The page and apps/api/scripts/generate-santa-camera-proofs.ts
 * both read these, so the published examples always used the prompts the page submits.
 * Keep this module dependency-free: the API proof script imports it by relative path.
 */
export const santaCaughtOnCameraPresets = [
  {
    id: "living-room",
    title: "Living-room camera",
    prompt:
      "Use the uploaded photo as the exact room. Keep the same camera position, walls, furniture, Christmas tree, decorations and lighting; do not redesign or move anything. Render it as a fixed high-angle home security camera clip at night: slightly wide lens, soft grainy low-light video, a faint blue-grey cast. Santa Claus in a classic red suit with white fur trim and a full white beard tiptoes in from the side of the frame carrying a sack, kneels to set a wrapped gift down near the tree, then glances up at the camera and raises a finger to his lips. One continuous take, the camera never moves. No other people, no text, no timestamp, no logos, no watermark. Silent clip.",
  },
  {
    id: "doorbell",
    title: "Doorbell camera",
    prompt:
      "Use the uploaded photo as the exact front door or porch. Keep the same door, walls, steps, plants, wreath and lighting; do not redesign or move anything. Render it as a fixed doorbell camera clip at night: wide fisheye lens with curved edges, slightly soft video, porch light glow, a few snowflakes drifting. Santa Claus in a classic red suit with white fur trim and a full white beard walks up to the door with a sack over his shoulder, sets a wrapped gift on the doormat, leans toward the camera, waves, and hurries off out of frame. One continuous take, the camera never moves. No other people, no text, no timestamp, no logos, no watermark. Silent clip.",
  },
  {
    id: "fireplace",
    title: "Down the chimney",
    prompt:
      "Use the uploaded photo as the exact room with its fireplace. Keep the same camera position, mantel, stockings, furniture, decorations and lighting; do not redesign or move anything. Render it as a fixed home security camera clip at night: slightly wide lens, soft grainy low-light video, warm glow from the hearth. A small puff of soot drifts out of the fireplace, then Santa Claus in a classic red suit with white fur trim and a full white beard climbs out, brushes off his sleeves, fills a stocking from his sack, and tiptoes away. One continuous take, the camera never moves. No other people, no text, no timestamp, no logos, no watermark. Silent clip.",
  },
] as const;
