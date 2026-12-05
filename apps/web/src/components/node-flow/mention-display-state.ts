import type { MentionSearchSnapshot } from "./mention-assets-cache";
import type { MentionAsset } from "./mention-library-model";

export type MentionMode = "root" | "search" | "folder";
export interface MentionDisplayState {
  ownerId: string | null;
  scope: string;
  epoch: number;
  mode: MentionMode;
  phase: "debouncing" | "loading" | "settled";
  items: MentionAsset[];
  hasCache: boolean;
}

export const emptyMentionDisplay: MentionDisplayState = {
  ownerId: null,
  scope: "root",
  epoch: 0,
  mode: "root",
  phase: "settled",
  items: [],
  hasCache: false,
};

export function mentionDisplayScope(search: string, folderId: string | null | undefined) {
  if (search) return { mode: "search" as const, scope: `search:${search}` };
  if (folderId !== undefined) return { mode: "folder" as const, scope: `folder:${folderId}` };
  return { mode: "root" as const, scope: "root" };
}

export interface MentionDisplayStart {
  ownerId: string | null;
  scope: string;
  mode: MentionMode;
  epoch: number;
  query: string;
  recent: MentionSearchSnapshot | null;
  folderCache?: MentionAsset[];
}

/** Only the latest-query snapshot bypasses debounce; other HTTP cache reads wait 300ms. */
export function startMentionDisplay(
  previous: MentionDisplayState,
  input: MentionDisplayStart,
): MentionDisplayState {
  const base = { ownerId: input.ownerId, scope: input.scope, epoch: input.epoch, mode: input.mode };
  if (!input.ownerId || input.mode === "root") return { ...emptyMentionDisplay, ...base };
  if (input.mode === "folder") {
    return {
      ...base,
      phase: input.folderCache === undefined ? "loading" : "settled",
      items: input.folderCache ?? [],
      hasCache: input.folderCache !== undefined,
    };
  }
  if (input.recent?.query === input.query)
    return { ...base, phase: "debouncing", items: input.recent.items, hasCache: true };
  const retain = previous.ownerId === input.ownerId && previous.mode === "search";
  return { ...base, phase: "debouncing", items: retain ? previous.items : [], hasCache: false };
}

type Identity = Pick<MentionDisplayState, "ownerId" | "scope" | "epoch">;
export type MentionDisplayAction =
  | { type: "start"; input: MentionDisplayStart }
  | ({ type: "request" } & Identity)
  | ({ type: "settle"; items: MentionAsset[] } & Identity)
  | { type: "invalidate"; ownerId: string };

export function mentionDisplayReducer(
  state: MentionDisplayState,
  action: MentionDisplayAction,
): MentionDisplayState {
  if (action.type === "start") return startMentionDisplay(state, action.input);
  if (action.type === "invalidate") {
    if (state.ownerId !== action.ownerId || state.mode !== "search") return state;
    return {
      ...state,
      items: [],
      hasCache: false,
      phase: state.phase === "debouncing" ? "debouncing" : "loading",
    };
  }
  if (
    state.ownerId !== action.ownerId ||
    state.scope !== action.scope ||
    state.epoch !== action.epoch
  )
    return state;
  if (action.type === "settle")
    return { ...state, items: action.items, phase: "settled", hasCache: true };
  return {
    ...state,
    phase: state.hasCache ? "settled" : "loading",
    items: state.hasCache ? state.items : [],
  };
}
