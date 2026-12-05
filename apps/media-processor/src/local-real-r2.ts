// Entry point used only by the opt-in local launcher.
import { parseDiscardRequest } from "./contracts.js";
import { MediaProcessorContainer, MediaProcessorService as Processor } from "./index.js";
import { handleR2BridgeRequest } from "./r2-bridge.js";

export { ContainerProxy } from "./index.js";
export { MediaProcessorContainer };

// The launcher embeds its loopback endpoint into this local bundle.
declare const LOCAL_R2_AUDIT_URL: string;

export class MediaProcessorService extends Processor {
  constructor(ctx: ExecutionContext, env: Env) {
    super(ctx, { ...env, LOCAL_COMPOSITION_SESSION: undefined });
  }

  override async discard(input: unknown) {
    parseDiscardRequest(input);
    return { status: "discarded" as const, deleted: 0 };
  }
}

MediaProcessorContainer.outboundByHost = {
  "media.r2": (request, env) => {
    const bucket = env.MEDIA_BUCKET;
    // The bridge checks the exact generation key and its signed capability before PUT.
    return handleR2BridgeRequest(request, {
      ...env,
      LOCAL_COMPOSITION_SESSION: undefined,
      MEDIA_BUCKET: {
        head: bucket.head.bind(bucket),
        get: bucket.get.bind(bucket),
        async put(key, bytes, options) {
          const sha256 = Buffer.from(await crypto.subtle.digest("SHA-256", bytes)).toString("hex");
          const record = async (event: string) => {
            const result = await fetch(LOCAL_R2_AUDIT_URL, {
              method: "POST",
              redirect: "manual",
              headers: {
                "x-audit-event": event,
                "x-audit-key": key,
                "x-audit-size": String(bytes.byteLength),
                "x-audit-sha256": sha256,
              },
            });
            if (result.status !== 204) throw new Error("Local R2 audit append failed");
          };
          // Record before the network call so even an interrupted PUT is traceable.
          await record("attempt");
          const object = await bucket.put(key, bytes, {
            ...options,
            sha256: options.sha256 ?? sha256,
            onlyIf: new Headers({ "If-None-Match": "*" }),
          });
          await record(object ? "created" : "exists");
          return object;
        },
      },
    });
  },
};

export default MediaProcessorService;
