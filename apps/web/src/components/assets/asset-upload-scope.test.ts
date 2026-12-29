import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import {
  ALLOWED_ASSET_MEDIA_TYPES,
  MAX_ASSET_AUDIO_SIZE,
  MAX_ASSET_IMAGE_SIZE,
  MAX_ASSET_VIDEO_SIZE,
} from "@repo/shared";
import { transformSync } from "esbuild";
import { normalizeImageFile } from "../../lib/image-upload-file";
import { uploadErrorMessage } from "../../lib/upload-error-message";
import {
  addUploadFailure,
  clearUploadFailures,
  createEmptyUploadFailures,
  selectRetryableUploadFailures,
} from "../../lib/upload-failures";
import { fileMatchesAccept } from "./asset-upload";
import { type AssetUploadProgress, createAssetUploadGuard } from "./asset-upload-guard";
import type { putAssetFile } from "./asset-upload-request";

const source = readFileSync(new URL("./asset-upload.tsx", import.meta.url), "utf8");
const hook = transformSync(
  source
    .slice(
      source.indexOf("export function useAssetUpload("),
      source.indexOf("export function useAssetDropZone("),
    )
    .replace("export ", ""),
  { loader: "tsx" },
).code;

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

type Options = {
  scopeKey?: string | null;
  accept?: string;
  queue?: boolean;
  onSettled?: (file: File) => void;
  onUploaded?: (asset: { id: string; width: number; height: number }) => Promise<void>;
};
type UploadHook = {
  handleFiles: (files: FileList, batchAccept?: string) => Promise<void>;
  isUploading: boolean;
  uploadProgress: Readonly<AssetUploadProgress> | null;
  cancelUpload: () => void;
  openFilePicker: () => void;
  inputRef: { current: { click: () => void } | null };
};

class ApiError extends Error {
  constructor(
    message: string,
    public code: string,
  ) {
    super(message);
  }
}

/** Execute the actual hook pipeline; only React scheduling and external I/O are replaced. */
function harness(
  pauseAt?: string,
  failedFile?: string,
  apiFailure?: { phase: string; code: string },
  dedupe?: { contentHash?: string | null; deduplicated?: boolean },
) {
  const reached = deferred();
  const release = deferred();
  const calls: string[] = [];
  const successes: string[] = [];
  const errors: string[] = [];
  const transports: string[] = [];
  const globalErrors: string[] = [];
  const progress: Array<AssetUploadProgress | null> = [];
  const puts: ({ file: File } & Parameters<typeof putAssetFile>[2])[] = [];
  const confirmations: Array<Record<string, unknown>> = [];
  const infos: string[] = [];
  const states: unknown[] = [];
  const refs: Array<{ current: unknown }> = [];
  let stateIndex = 0;
  let refIndex = 0;
  let cleanup: (() => void) | undefined;
  let effectMounted = false;
  let options: Options | undefined;
  let paused = false;
  const stage = async <T>(name: string, value: T) => {
    calls.push(name);
    if (name === pauseAt && !paused) {
      paused = true;
      reached.resolve();
      await release.promise;
    }
    return value;
  };
  const client = (transport: "api" | "quiet") => ({
    api: {
      assets: {
        presign: {
          $post: async () => {
            transports.push(`${transport}:presign`);
            const response = await stage("presign", {
              json: () =>
                stage("presignJson", {
                  success: true,
                  data: { uploadUrl: "https://upload.example/file", key: "uploaded-key" },
                }),
            });
            if (apiFailure?.phase === "presign") {
              if (transport === "api") globalErrors.push(apiFailure.code);
              throw new ApiError("Remote upload error", apiFailure.code);
            }
            return response;
          },
          confirm: {
            $post: async ({ json }: { json: Record<string, unknown> }) => {
              transports.push(`${transport}:confirm`);
              confirmations.push(json);
              const response = await stage("confirm", {
                json: () =>
                  stage("confirmJson", {
                    success: true,
                    data: {
                      id: "confirmed-asset",
                      r2Url: "https://cdn.example/file",
                      type: "image",
                      title: "File",
                      ...(dedupe?.deduplicated ? { deduplicated: true } : {}),
                    },
                  }),
              });
              if (apiFailure?.phase === "confirm") {
                if (transport === "api") globalErrors.push(apiFailure.code);
                throw new ApiError("Remote upload error", apiFailure.code);
              }
              return response;
            },
          },
        },
      },
    },
  });
  const useUpload = runInNewContext(`${hook}; useAssetUpload`, {
    Error,
    ApiError,
    useTranslation: () => ({ t: (key: string) => key }),
    useQueryClient: () => ({
      invalidateQueries: () => {
        calls.push("invalidate");
      },
    }),
    useCallback: (callback: unknown) => callback,
    useRef: (initial: unknown) => {
      const index = refIndex++;
      refs[index] ??= { current: initial };
      return refs[index];
    },
    useState: (initial: unknown) => {
      const index = stateIndex++;
      if (index >= states.length)
        states[index] = typeof initial === "function" ? initial() : initial;
      return [
        states[index],
        (value: unknown) => {
          states[index] = value;
          if (index === 1) {
            const state = value as { progress: AssetUploadProgress } | null;
            progress.push(state ? { ...state.progress } : null);
          }
        },
      ];
    },
    useEffect: (effect: () => () => void) => {
      if (effectMounted) return;
      effectMounted = true;
      cleanup = effect();
    },
    createAssetUploadGuard,
    createEmptyUploadFailures,
    addUploadFailure,
    clearUploadFailures,
    selectRetryableUploadFailures,
    normalizeImageFile: async (file: File) => {
      const result = await stage("normalize", await normalizeImageFile(file));
      if (file.name === failedFile) throw new Error("Unsupported file");
      return result;
    },
    fileMatchesAccept,
    ALLOWED_ASSET_MEDIA_TYPES,
    MAX_ASSET_AUDIO_SIZE,
    MAX_ASSET_IMAGE_SIZE,
    MAX_ASSET_VIDEO_SIZE,
    api: client("api"),
    quietApi: client("quiet"),
    putAssetFile: (_url: string, file: File, init: Parameters<typeof putAssetFile>[2]) => {
      puts.push({ file, ...init });
      return stage("put", { ok: true });
    },
    getAudioDuration: () => stage("audioMetadata", 1),
    getImageDimensions: () => stage("imageMetadata", { width: 640, height: 480 }),
    getVideoMeta: () => stage("videoMetadata", { width: 1280, height: 720, duration: 5 }),
    toast: {
      success: (message: string) => successes.push(message),
      info: (message: string) => infos.push(message),
      error: (message: string) => errors.push(message),
    },
    i18n: { t: (key: string) => key },
    hashAssetContent: async () => dedupe?.contentHash ?? null,
    uploadErrorMessage,
  }) as (input?: Options) => UploadHook;
  const render = (next = options) => {
    options = next;
    stateIndex = 0;
    refIndex = 0;
    return useUpload(options);
  };
  return {
    calls,
    successes,
    infos,
    errors,
    transports,
    globalErrors,
    progress,
    puts,
    confirmations,
    reached,
    release,
    stage,
    render,
    unmount() {
      cleanup?.();
      effectMounted = false;
    },
  };
}

function files(...values: File[]) {
  return values as unknown as FileList;
}
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const image = () => new File([png], "image.png", { type: "image/png" });
const phases = [
  "normalize",
  "presign",
  "presignJson",
  "put",
  "imageMetadata",
  "confirm",
  "confirmJson",
  "onUploaded",
];

for (const phase of phases) {
  test(`scope invalidation during ${phase} prevents later stages and the next file`, async () => {
    const h = harness(phase);
    const onUploaded = () => h.stage("onUploaded", undefined);
    const upload = h.render({ scopeKey: "alice:project:opening", onUploaded });
    const result = upload.handleFiles(files(image(), image()));
    await h.reached.promise;
    assert.equal(h.render().isUploading, true);
    assert.equal(await upload.handleFiles(files(image())), undefined);
    assert.equal(h.calls.filter((call) => call === "normalize").length, 1);
    h.render({ scopeKey: "bob:project:opening", onUploaded });
    assert.equal(h.render().uploadProgress, null);
    h.render({ scopeKey: "alice:project:opening", onUploaded });
    h.release.resolve();
    await result;
    assert.deepEqual(h.calls, phases.slice(0, phases.indexOf(phase) + 1));
    assert.deepEqual(h.successes, []);
    assert.deepEqual(h.errors, []);
    assert.equal(h.render().isUploading, false);
  });
}

test("scoped presign and confirm use quiet transport while legacy calls retain api", async () => {
  for (const scopeKey of [undefined, "alice:project:opening"]) {
    const h = harness();
    await h.render(scopeKey === undefined ? undefined : { scopeKey }).handleFiles(files(image()));
    const transport = scopeKey === undefined ? "api" : "quiet";
    assert.deepEqual(h.transports, [`${transport}:presign`, `${transport}:confirm`]);
  }
});

for (const phase of ["presign", "confirm"]) {
  test(`an expired ${phase} rejection has no global effect, local toast or callback`, async () => {
    const h = harness(phase, undefined, { phase, code: "INSUFFICIENT_STORAGE" });
    const result = h
      .render({
        scopeKey: "alice",
        onUploaded: () => h.stage("onUploaded", undefined),
      })
      .handleFiles(files(image(), image()));
    await h.reached.promise;
    h.render({ scopeKey: null });
    h.release.resolve();
    await result;
    assert.equal(
      h.transports.every((transport) => transport.startsWith("quiet:")),
      true,
    );
    assert.deepEqual(h.globalErrors, []);
    assert.deepEqual(h.errors, []);
    assert.deepEqual(h.successes, []);
    assert.equal(h.calls.includes("onUploaded"), false);
    assert.equal(h.calls.filter((call) => call === "normalize").length, 1);
  });
}

test("active scoped ApiErrors keep localized storage, rate and size failure reasons", async () => {
  for (const code of ["INSUFFICIENT_STORAGE", "RATE_LIMITED", "UPLOAD_SIZE_MISMATCH"]) {
    const h = harness(undefined, undefined, { phase: "presign", code });
    await h.render({ scopeKey: "alice" }).handleFiles(files(image()));
    assert.deepEqual(h.errors, [uploadErrorMessage({ code }, "canvas:errors.uploadFailed")]);
    assert.deepEqual(h.globalErrors, []);
    assert.deepEqual(h.successes, []);
  }
});

test("null blocks new uploads and the file picker; stale handlers cannot claim a new scope", async () => {
  const h = harness();
  const old = h.render({ scopeKey: "alice" });
  let clicks = 0;
  old.inputRef.current = {
    click: () => {
      clicks++;
    },
  };
  const blocked = h.render({ scopeKey: null });
  blocked.openFilePicker();
  await blocked.handleFiles(files(image()));
  h.render({ scopeKey: "bob" });
  old.openFilePicker();
  await old.handleFiles(files(image()));
  assert.equal(clicks, 0);
  assert.deepEqual(h.calls, []);
});

test("unmount permanently invalidates in-flight work even after a same-scope remount", async () => {
  const h = harness("confirmJson");
  const upload = h.render({
    scopeKey: "alice",
    onUploaded: () => h.stage("onUploaded", undefined),
  });
  const result = upload.handleFiles(files(image(), image()));
  await h.reached.promise;
  h.unmount();
  assert.equal(h.render().isUploading, false);
  h.release.resolve();
  await result;
  assert.equal(h.calls.includes("onUploaded"), false);
  assert.deepEqual(h.successes, []);
});

test("legacy uploads remain binary and progress counts failed files before continuing", async () => {
  const h = harness("presign", "bad.png");
  const upload = h.render();
  const good = image();
  const result = upload.handleFiles(
    files(new File(["bad"], "bad.png", { type: "image/png" }), good),
  );
  await h.reached.promise;
  const progress = h.render().uploadProgress;
  assert.ok(progress);
  assert.equal(progress.completed, 1);
  assert.equal(progress.total, 2);
  h.release.resolve();
  await result;
  assert.equal(h.puts[0].file, good);
  assert.deepEqual(h.errors, ["Unsupported file"]);
  assert.deepEqual(h.successes, ["toast.uploaded"]);
  assert.deepEqual(h.progress, [
    { completed: 0, total: 2, fraction: 0, fileName: "bad.png", processing: false },
    { completed: 1, total: 2, fraction: 3 / 11, fileName: "image.png", processing: false },
    { completed: 2, total: 2, fraction: 1, fileName: "image.png", processing: false },
    null,
  ]);
  assert.equal(h.render().uploadProgress, null);
});

test("video uploads keep metadata and callback dimensions in the existing pipeline", async () => {
  const h = harness();
  const received: Array<{ id: string; width: number; height: number }> = [];
  const video = new File(["binary-video"], "video.mp4", { type: "video/mp4" });
  Object.defineProperty(video, "size", { value: 78 * 1024 * 1024 });
  await h
    .render({
      scopeKey: "alice",
      onUploaded: async (asset) => {
        received.push(asset);
      },
    })
    .handleFiles(files(video));
  assert.equal(h.puts[0].file, video);
  assert.equal(h.confirmations[0].duration, 5);
  assert.equal(received[0].width, 1280);
  assert.equal(received[0].height, 720);
  assert.deepEqual(h.successes, ["toast.uploaded"]);
});

test("a stale batch cannot finish or increment progress for the new scope's batch", () => {
  const guard = createAssetUploadGuard();
  guard.sync("alice");
  const old = guard.start("alice", [{ file: image() }, { file: image() }])!;
  guard.sync("bob");
  const next = guard.start("bob", [{ file: image() }])!;
  guard.finish(old);
  assert.equal(guard.complete(old), null);
  assert.equal(guard.isCurrent(next), true);
  assert.equal(guard.complete(next)?.completed, 1);
});

test("confirm deduplicated reuse keeps the asset callback and shows the info toast", async () => {
  const h = harness(undefined, undefined, undefined, { deduplicated: true });
  const received: Array<{ id: string; width: number; height: number }> = [];
  await h
    .render({
      scopeKey: "alice",
      onUploaded: async (asset) => {
        received.push(asset);
      },
    })
    .handleFiles(files(image()));
  assert.equal(received[0]?.id, "confirmed-asset");
  assert.equal(received[0]?.width, 640);
  assert.equal(received[0]?.height, 480);
  assert.deepEqual(h.successes, []);
  assert.deepEqual(h.infos, ["nodeFlow:library.uploadDeduplicated"]);
  assert.equal(h.calls.filter((call) => call === "invalidate").length, 2);
  assert.equal(h.render().isUploading, false);
});

test("an available content hash is forwarded in the confirm body and absent otherwise", async () => {
  const hash = "a".repeat(64);
  const hashed = harness(undefined, undefined, undefined, { contentHash: hash });
  await hashed.render({ scopeKey: "alice" }).handleFiles(files(image()));
  assert.equal(hashed.confirmations[0]?.contentHash, hash);
  assert.deepEqual(hashed.successes, ["toast.uploaded"]);
  assert.deepEqual(hashed.infos, []);

  const unhashed = harness();
  await unhashed.render({ scopeKey: "alice" }).handleFiles(files(image()));
  assert.equal("contentHash" in (unhashed.confirmations[0] ?? {}), false);
  assert.deepEqual(unhashed.successes, ["toast.uploaded"]);
});

test("batch type is checked after normalization, before any network requests", async () => {
  const h = harness();
  const uploader = h.render({ scopeKey: "alice", accept: "image/*,video/*,audio/*" });
  const mislabeled = new File([png], "image.mp3", { type: "audio/mpeg" });
  const video = new File(["movie"], "movie.mp4", { type: "video/mp4" });
  await uploader.handleFiles(files(image(), mislabeled, video), "audio/*");
  assert.deepEqual(h.calls, ["normalize", "normalize", "normalize"]);
  assert.deepEqual(h.transports, []);
  assert.deepEqual(h.puts, []);
  assert.equal(h.confirmations.length, 0);
  assert.equal(h.errors.length, 3);

  const mp3 = new File(["ID3"], "voice.mp3", { type: "audio/mpeg" });
  await uploader.handleFiles(files(mp3), "audio/*");
  assert.deepEqual(h.transports, ["quiet:presign", "quiet:confirm"]);
  assert.equal(h.confirmations[0]?.contentType, "audio/mpeg");
  await uploader.handleFiles(files(image()));
  assert.equal(h.confirmations[1]?.contentType, "image/png");
});

test("a batch cannot widen the surface's allowed types", async () => {
  const h = harness();
  const mp3 = new File(["ID3"], "voice.mp3", { type: "audio/mpeg" });
  await h.render({ accept: "image/*" }).handleFiles(files(mp3), "audio/*");
  assert.deepEqual(h.calls, ["normalize"]);
  assert.equal(h.errors.length, 1);
});

const named = (name: string) => new File([png], name, { type: "image/png" });

test("a queueing upload reports bytes and takes more files with their own accept rule", async () => {
  const h = harness("put");
  const settled: string[] = [];
  const upload = h.render({
    scopeKey: "alice",
    queue: true,
    onSettled: (file) => settled.push(file.name),
  });
  const result = upload.handleFiles(files(named("a.png")));
  await h.reached.promise;
  h.puts[0].onSent(0.5);
  assert.equal(h.render().uploadProgress?.fraction, 0.5);
  await upload.handleFiles(files(named("b.png")), "image/*");
  await upload.handleFiles(files(named("c.png")), "video/*");
  assert.equal(h.render().uploadProgress?.total, 3);
  h.puts[0].onSent(1);
  assert.equal(h.render().uploadProgress?.processing, true);
  h.release.resolve();
  await result;
  assert.deepEqual(settled, ["a.png", "b.png", "c.png"]);
  assert.deepEqual(
    h.puts.map(({ file }) => file.name),
    ["a.png", "b.png"],
  );
  assert.deepEqual(h.errors, ["c.png: canvas:errors.uploadUnsupportedType"]);
  assert.equal(h.render().isUploading, false);
});

test("one failed file is named and the rest still upload", async () => {
  const h = harness(undefined, "bad.png");
  await h
    .render({ scopeKey: "alice", queue: true })
    .handleFiles(files(named("a.png"), named("bad.png"), named("c.png")));
  assert.deepEqual(h.errors, ["bad.png: Unsupported file"]);
  assert.equal(h.confirmations.length, 2);
});

test("cancelling mid-file aborts it, keeps finished files and allows a new batch at once", async () => {
  const h = harness("put");
  const uploaded: string[] = [];
  const options = {
    scopeKey: "alice",
    queue: true,
    onUploaded: async (asset: { id: string }) => {
      uploaded.push(asset.id);
    },
  };
  const upload = h.render(options);
  const result = upload.handleFiles(files(named("a.png"), named("b.png")));
  await h.reached.promise;
  upload.cancelUpload();
  assert.equal(h.puts[0].signal.aborted, true);
  assert.equal(h.render().uploadProgress, null);
  await h.render().handleFiles(files(named("c.png")));
  h.release.resolve();
  await result;
  assert.deepEqual(
    h.puts.map(({ file }) => file.name),
    ["a.png", "c.png"],
  );
  assert.deepEqual(uploaded, ["confirmed-asset"]);
  assert.deepEqual(h.errors, []);
  assert.equal(h.render().isUploading, false);
});

test("a scope change aborts the running request", async () => {
  const h = harness("put");
  const result = h.render({ scopeKey: "alice" }).handleFiles(files(image()));
  await h.reached.promise;
  assert.equal(h.puts[0].signal.aborted, false);
  h.render({ scopeKey: "bob" });
  assert.equal(h.puts[0].signal.aborted, true);
  h.release.resolve();
  await result;
  assert.deepEqual(h.errors, []);
});
