const SHARED = /\/node_modules\/|\/src\/lib\/dom-test-setup\.ts/;

export async function resolve(specifier, context, nextResolve) {
  const result = await nextResolve(specifier, context);
  const run = context.parentURL?.match(/[?&]run=(\d+)/)?.[1];
  if (!run || !result.url.startsWith("file:") || SHARED.test(result.url)) return result;
  if (/[?&]run=/.test(result.url)) return result;
  return { ...result, url: `${result.url}${result.url.includes("?") ? "&" : "?"}run=${run}` };
}
