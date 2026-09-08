// Retain the key until the server acknowledges the task. An uncertain response
// must not turn a manual retry (or reload) into a second paid generation.
export function getGenerationSubmissionKey<T extends { projectId: string }>(
  input: T,
  mediaType: "image" | "video",
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem"> = window.sessionStorage,
) {
  const key = `berryon:generation-attempt:${input.projectId}:${mediaType}`;
  const payload = JSON.stringify(input);
  let previous: { payload?: string; id?: string } | null = null;
  try {
    previous = JSON.parse(storage.getItem(key) ?? "null");
  } catch {
    /* Replace malformed attempts. */
  }
  const id =
    previous?.payload === payload && typeof previous.id === "string"
      ? previous.id
      : crypto.randomUUID();
  storage.setItem(key, JSON.stringify({ payload, id }));
  return {
    id,
    complete: () => {
      // An earlier completion must not delete a newer submission's identity.
      try {
        if (storage.getItem(key) === JSON.stringify({ payload, id })) storage.removeItem(key);
      } catch {
        /* The task is accepted; storage cleanup must not report submission failure. */
      }
    },
  };
}
