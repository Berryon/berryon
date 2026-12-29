import { enterHeavyQueue } from "./heavy-queue.mjs";

export default async function setup({ vitest }) {
  if (vitest.config.watch || vitest.filenamePattern?.length) return;
  return await enterHeavyQueue("API tests");
}
