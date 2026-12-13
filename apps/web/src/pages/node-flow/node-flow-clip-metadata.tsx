import type { useNodeFlow } from "./use-node-flow";

// Library inserts and restored results can lack duration. Only fetch metadata for
// clips actually feeding a video node, and ignore events from replaced media.
export function NodeFlowClipMetadata({
  document,
  hydrateClipDuration,
}: Pick<ReturnType<typeof useNodeFlow>, "document" | "hydrateClipDuration">) {
  const targets = new Set(
    document.nodes.filter((node) => node.type === "video").map((node) => node.id),
  );
  const sources = new Set(
    document.edges.filter((edge) => targets.has(edge.target)).map((edge) => edge.source),
  );
  return document.nodes.map(({ id, type, media }) => {
    if (!sources.has(id) || !media || media.duration || (type !== "video" && type !== "audio"))
      return null;
    const Clip = type;
    return (
      <Clip
        key={JSON.stringify([id, media.url])}
        hidden
        preload="metadata"
        src={media.url}
        onLoadedMetadata={(event) => {
          const duration = event.currentTarget.duration;
          if (!Number.isFinite(duration) || duration <= 0 || duration > 100_000) return;
          hydrateClipDuration(id, media.url, duration);
        }}
      />
    );
  });
}
