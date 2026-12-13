import { afterEach, expect, it, vi } from "vitest";
import { db } from "../db";
import { aiImages, subjectRefs } from "../db/schema";
import { createTestProject, createTestUser } from "../test/setup";
import subjectsRoute from "./subjects";

const session = vi.hoisted(() => vi.fn());
vi.mock("../lib/mock-session", () => ({ getSessionOrMock: session }));
afterEach(() => vi.unstubAllEnvs());

function post(path: string, body: unknown) {
  return subjectsRoute.request(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

it("checks ownership on create and replacement and rehydrates stored keys with the active media origin", async () => {
  vi.stubEnv("SELF_HOST_MODE", "true");
  vi.stubEnv("S3_PUBLIC_URL", "http://localhost:8080/media");
  vi.stubEnv("S3_FORCE_PATH_STYLE", "false");
  const owner = await createTestUser();
  session.mockResolvedValue({ user: owner });
  const project = await createTestProject(owner.id);
  const key = "projects/p/images/a.png";
  const url = `http://localhost:8080/media/${key}`;
  const [image] = await db
    .insert(aiImages)
    .values({
      projectId: project.id,
      userId: owner.id,
      prompt: "fixture",
      r2Key: key,
      r2Url: url,
      width: 1,
      height: 1,
      fileSize: 12,
      mimeType: "image/png",
      mediaType: "image",
      status: "completed",
    })
    .returning();
  const ref = { mediaId: image.id, url, mediaType: "image" };
  expect(
    (
      await post("/create", {
        name: "Foreign",
        refs: [{ ...ref, url: "https://foreign.example/a.png" }],
      })
    ).status,
  ).toBe(400);
  const created = await post("/create", { name: "My subject", refs: [ref] });
  expect(created.status).toBe(200);
  const { data } = (await created.json()) as { data: { id: string; refs: unknown[] } };
  expect(data.refs).toEqual([ref]);
  expect(await db.select().from(subjectRefs)).toMatchObject([{ url: key }]);
  expect((await post("/update", { id: data.id, refs: [{ ...ref, url: `${url}x` }] })).status).toBe(
    403,
  );
  vi.stubEnv("S3_PUBLIC_URL", "https://custom.example/media");
  const updated = { ...ref, url: `https://custom.example/media/${key}` };
  expect(await (await post("/list", {})).json()).toMatchObject({
    data: { items: [{ refs: [updated] }] },
  });
  expect(await (await post("/update", { id: data.id, refs: [updated] })).json()).toMatchObject({
    data: { refs: [updated] },
  });
});
