import type { ReviewCamera } from "@repo/shared";

/** Fit the owner's visible region while preserving its center on a different screen. */
export function fitReviewCamera(camera: ReviewCamera, width: number, height: number) {
  const z = Math.min(width / camera.screenWidth, height / camera.screenHeight) * camera.z;
  const centerX = camera.screenWidth / camera.z / 2 - camera.x;
  const centerY = camera.screenHeight / camera.z / 2 - camera.y;
  return { x: width / z / 2 - centerX, y: height / z / 2 - centerY, z };
}
