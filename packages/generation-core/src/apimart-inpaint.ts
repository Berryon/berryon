/** The staged alpha mask selects the region to edit, independently of source/output format. */
export function buildApimartInpaintBody(request: {
  prompt: string;
  imageData: string;
  maskData: string;
}) {
  if (typeof request.prompt !== "string" || !request.prompt.trim()) {
    throw new Error("Inpaint prompt is required");
  }
  for (const value of [request.imageData, request.maskData]) {
    if (value.startsWith("data:image/")) continue;
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) {
      throw new Error("Inpaint inputs must be staged HTTPS images");
    }
  }
  return {
    model: "gpt-image-2-official",
    prompt: request.prompt,
    image_urls: [request.imageData],
    mask_url: request.maskData,
    size: "auto",
    resolution: "1k",
    quality: "medium",
    output_format: "webp",
    n: 1,
  };
}
