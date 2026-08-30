export function getExpandedScriptHeight(
  currentHeight: number,
  visibleContentHeight: number,
  renderedContentHeight: number,
): number {
  const overflow = Math.ceil(renderedContentHeight - visibleContentHeight);
  return overflow > 0 ? currentHeight + overflow : currentHeight;
}

export function getFittedScriptHeight(
  headerHeight: number,
  renderedContentHeight: number,
  contentPaddingHeight: number,
  borderHeight: number,
): number {
  return Math.max(
    160,
    Math.ceil(headerHeight + renderedContentHeight + contentPaddingHeight + borderHeight),
  );
}
