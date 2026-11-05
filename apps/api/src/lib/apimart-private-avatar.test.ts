import { describe, expect, it, vi } from "vitest";
import { ApimartPrivateAvatarClient } from "./apimart-private-avatar";
import type { ProviderFetch } from "./apimart-provider-http";

const API_KEY = "apimart-secret";
const BASE_URL = "https://api.apimart.test";
const USER_ID = "user-1";
const IMAGES = ["https://img.berryon.art/users/user-1/marketing-tools/uploads/a.png"];

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    headers: { "content-type": "application/json" },
    status,
  });
}

function createFetchMock() {
  return vi.fn<ProviderFetch>();
}

function createClient(fetchImpl: ProviderFetch, overrides: { timeoutMs?: number } = {}) {
  return new ApimartPrivateAvatarClient({
    apiKey: API_KEY,
    baseUrl: BASE_URL,
    fetchImpl,
    pollIntervalMs: 1,
    requestTimeoutMs: 100,
    sleep: async () => {},
    timeoutMs: overrides.timeoutMs ?? 5_000,
  });
}

function submitResponse(taskId = "review-task-1") {
  return jsonResponse({ data: { id: taskId, status: "processing" } });
}

function taskResponse(value: unknown) {
  return jsonResponse({ data: { id: "review-task-1", ...(value as object) } });
}

describe("APIMart private-avatar review client", () => {
  it("submits the uploaded photos and returns approved asset refs", async () => {
    const fetchMock = createFetchMock()
      .mockResolvedValueOnce(submitResponse())
      .mockResolvedValueOnce(taskResponse({ status: "processing" }))
      .mockResolvedValueOnce(
        taskResponse({
          result: {
            failed_assets: [],
            usable_assets: [
              { asset_id: "one", asset_url: "asset://asset-one", status: "Active" },
              { asset_id: "two", asset_url: "asset://asset-two", status: "Active" },
            ],
          },
          status: "completed",
        }),
      );

    const review = await createClient(fetchMock).review({ imageUrls: IMAGES, userId: USER_ID });

    expect(review).toMatchObject({
      assetUrls: ["asset://asset-one", "asset://asset-two"],
      kind: "approved",
      taskId: "review-task-1",
    });
    const [submitUrl, submitInit] = fetchMock.mock.calls[0];
    expect(submitUrl).toBe(`${BASE_URL}/v1/seedance2/private-avatar`);
    expect(submitInit?.method).toBe("POST");
    expect(new Headers(submitInit?.headers).get("authorization")).toBe(`Bearer ${API_KEY}`);
    expect(JSON.parse(String(submitInit?.body))).toEqual({
      asset_type: "Image",
      assets: [{ name: `berryon-${USER_ID}-1`, url: IMAGES[0] }],
      project_name: "default",
    });
    expect(fetchMock.mock.calls[1]?.[0]).toBe(`${BASE_URL}/v1/tasks/review-task-1?language=zh`);
  });

  it("treats a provider refusal, including partial asset failures, as refused", async () => {
    const fetchMock = createFetchMock()
      .mockResolvedValueOnce(submitResponse())
      .mockResolvedValueOnce(
        taskResponse({
          result: {
            failed_assets: [{ asset_url: "https://example.com/rejected.png" }],
            usable_assets: [{ asset_url: "asset://asset-one", status: "Active" }],
          },
          status: "failed",
        }),
      );

    const review = await createClient(fetchMock).review({ imageUrls: IMAGES, userId: USER_ID });

    expect(review.kind).toBe("refused");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("returns timeout while the provider review is still processing", async () => {
    const fetchMock = createFetchMock();
    fetchMock
      .mockResolvedValueOnce(submitResponse())
      .mockImplementation(async () => taskResponse({ status: "processing" }));

    const review = await createClient(fetchMock, { timeoutMs: 30 }).review({
      imageUrls: IMAGES,
      userId: USER_ID,
    });

    expect(review.kind).toBe("timeout");
    expect(review.taskId).toBe("review-task-1");
    expect(fetchMock.mock.calls.length).toBeGreaterThan(2);
  });

  it("retries a transient poll transport failure", async () => {
    const fetchMock = createFetchMock()
      .mockResolvedValueOnce(submitResponse())
      .mockRejectedValueOnce(new TypeError("fetch failed"))
      .mockResolvedValueOnce(
        taskResponse({
          result: {
            usable_assets: [{ asset_url: "asset://asset-one", status: "Active" }],
          },
          status: "completed",
        }),
      );

    const review = await createClient(fetchMock).review({ imageUrls: IMAGES, userId: USER_ID });

    expect(review).toMatchObject({ assetUrls: ["asset://asset-one"], kind: "approved" });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("throws when the provider task cannot be submitted", async () => {
    const fetchMock = createFetchMock().mockResolvedValueOnce(
      jsonResponse({ error: { message: "invalid asset" } }, 400),
    );

    await expect(
      createClient(fetchMock).review({ imageUrls: IMAGES, userId: USER_ID }),
    ).rejects.toThrow("invalid asset");
  });
});
