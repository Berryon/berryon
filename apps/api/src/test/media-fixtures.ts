import { db } from "../db";
import { aiImages } from "../db/schema";
export async function createTestMediaReference(
  userId: string,
  key = `test-media/${crypto.randomUUID()}.png`,
) {
  const url = `https://img.berryon.art/${key}`;
  await db.insert(aiImages).values({
    userId,
    source: "ai",
    r2Key: key,
    r2Url: url,
    width: 2,
    height: 2,
    fileSize: 80,
    status: "completed",
  });
  return url;
}
