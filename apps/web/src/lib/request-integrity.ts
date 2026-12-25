export async function fetchWithRequestIntegrity(
  input: RequestInfo | URL,
  init?: RequestInit,
  fetchImpl?: typeof fetch,
): Promise<Response> {
  const runFetch = fetchImpl ?? globalThis.fetch;
  return runFetch(input, init);
}
