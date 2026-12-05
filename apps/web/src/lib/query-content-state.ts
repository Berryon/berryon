/** Keep the last successful result visible through background fetches and failures. */
export function queryContentState(data: unknown, isError: boolean) {
  if (data != null) return "ready";
  return isError ? "error" : "loading";
}
