/** Inputs are staged PNGs; transparent mask pixels select the region to edit. */
export function buildApimartInpaintBody(request: {
  prompt: string;
  imageData: string;
  maskData: string;
}) {
  if (typeof request.prompt !== "string" || !request.prompt.trim()) {
    throw new Error("Inpaint prompt is required");
  }
  for (const value of [request.imageData, request.maskData]) {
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
    output_format: "png",
    n: 1,
  };
}
