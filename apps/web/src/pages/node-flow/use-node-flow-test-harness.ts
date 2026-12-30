import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import {
  compactNodeFlowRun,
  createNodeFlowDocument,
  type NodeFlowDocument,
  nodeFlowDocumentSchema,
} from "@repo/shared";
import { transformSync } from "esbuild";
import { getApiKeyNeed, getDesktopAiNeed } from "../../lib/api-keys.ts";
import { createCanvasSaveQueue, saveBeforeCanvasDeparture } from "../../lib/canvas-save-queue.ts";
import {
  beginNodeFlowRun,
  createNodeFlowNode,
  createNodeFlowSubmission,
  editIdleNodeFlow,
  failNodeFlowSubmission,
  getNodeFlowRun,
  isNodeFlowRunActive,
  restoreNodeFlowDocument,
} from "../../lib/node-flow.ts";
import { readNodeFlowBatchResultMode } from "../../lib/node-flow-batch-result-preferences.ts";
import { interpretNodeFlowCancelTasks } from "../../lib/node-flow-cancel.ts";
import { prepareNodeFlowImageEdit } from "../../lib/node-flow-image-operation";
import {
  applySettledNodeFlowTask,
  openNodeFlowDocument,
  settleNodeFlowLayout,
} from "../../lib/node-flow-placement.ts";
import { quoteNodeFlowRequest } from "../../lib/node-flow-quote";
import { markNodeFlowRunCancelRequested } from "../../lib/node-flow-run-lifecycle.ts";
import {
  createNodeFlowSaveRetry,
  equalNodeFlowSaveSnapshot,
  rebaseFlowResults,
} from "../../lib/node-flow-save-retry.ts";
import { CanvasSaveTimeoutError, runWithSaveTimeout } from "../../lib/save-timeout.ts";
import { useInputUploads } from "../../stores/use-input-uploads.ts";
import type { UseNodeFlowOptions, useNodeFlow } from "./use-node-flow";

const source = readFileSync(new URL("./use-node-flow.ts", import.meta.url), "utf8");
const hookSource = transformSync(
  source.slice(source.indexOf("export function useNodeFlow")).replace("export ", ""),
  { loader: "ts" },
).code;
export const projectId = "00000000-0000-4000-8000-000000000001";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
    public details?: Record<string, unknown>,
  ) {
    super(message);
  }
}

export function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((accept, fail) => {
    resolve = accept;
    reject = fail;
  });
  return { promise, resolve, reject };
}

export function setup({
  persist = async (_document: NodeFlowDocument) => {},
  submit = async (_key: string) => ({
    id: crypto.randomUUID(),
    projectId,
    status: "queued",
    results: [],
    errorMessage: null,
  }),
  billingEnabled = true,
  gate = async () => false,
  confirm = async () => false,
  initialDocument,
  server,
  initialTitle = "Test canvas",
  statusTasks = [],
  autosave = false,
  readProject,
  createRun = createNodeFlowSubmission,
  cancel = async () => ({ success: true, data: { tasks: [] } }),
  saveTimeoutMs,
}: {
  persist?: (document: NodeFlowDocument) => Promise<void>;
  submit?: (key: string) => Promise<unknown>;
  billingEnabled?: boolean;
  gate?: () => Promise<boolean>;
  confirm?: () => Promise<boolean>;
  initialDocument?: NodeFlowDocument;
  server?: UseNodeFlowOptions["server"];
  initialTitle?: string;
  statusTasks?: unknown[];
  autosave?: boolean;
  readProject?: () => Promise<{ name: string; canvasData: unknown }>;
  createRun?: typeof createNodeFlowSubmission;
  cancel?: (
    taskIds: string[],
  ) => Promise<
    { success: true; data: { tasks: unknown[] } } | { success: false; error: { message: string } }
  >;
  saveTimeoutMs?: number;
} = {}) {
  const initial = initialDocument ?? createNodeFlowDocument();
  if (!initialDocument) {
    initial.nodes = [
      createNodeFlowNode(
        "image",
        { x: 0, y: 0 },
        {
          id: "reference",
          media: { id: "upload", url: "https://img.berryon.ai/reference.png" },
        },
      ),
      createNodeFlowNode(
        "image",
        { x: 400, y: 0 },
        { id: "image", prompt: "Create variations", count: 3 },
      ),
    ];
    initial.edges = [{ id: "reference-image", source: "reference", target: "image" }];
  }
  const snapshots: NodeFlowDocument[] = [];
  const savedTitles: string[] = [];
  const submittedKeys: string[] = [];
  const submittedInputs: unknown[] = [];
  const events: string[] = [];
  const errors: string[] = [];
  const slots: unknown[] = [];
  let cursor = 0;
  let clock = 0;
  let timerId = 0;
  const timers = new Map<number, { at: number; callback: () => void }>();
  let debounceDocument: unknown;
  let debounceConflict: unknown;
  let debounceCleanup: (() => void) | undefined;
  let pollingEffect: (() => () => void) | undefined;
  let mountCleanup: (() => void) | undefined;
  let mountedOnce = false;
  let departureEffect: (() => (() => void) | undefined) | undefined;
  const blocker = {
    state: "unblocked",
    proceed: () => events.push("proceed"),
    reset: () => events.push("reset"),
  };
  const polledIds: string[][] = [];
  const cancelRequests: string[][] = [];
  const invalidatedQueries: unknown[] = [];
  const saveTimeoutRequests: number[] = [];
  const infos: string[] = [];
  let blocksNavigation: (transition: {
    currentLocation: { pathname: string };
    nextLocation: { pathname: string };
  }) => boolean = () => false;
  const updateProject = async ({
    data,
  }: {
    data: { canvasData: NodeFlowDocument; name: string };
  }) => {
    const snapshot = structuredClone(data.canvasData);
    snapshots.push(snapshot);
    savedTitles.push(data.name);
    events.push("save");
    await persist(snapshot);
  };
  const submittedCaps: number[] = [];
  const submitTask = async (
    _input: unknown,
    key: string,
    approval: { approvedMicroUsd: number; beforePost: () => void },
  ) => {
    approval.beforePost();
    submittedCaps.push(approval.approvedMicroUsd);
    events.push("submit");
    submittedKeys.push(key);
    submittedInputs.push(structuredClone(_input));
    return submit(key);
  };
  const globals = {
    Error,
    crypto,
    useState<T>(value: T | (() => T)) {
      const index = cursor++;
      if (!(index in slots))
        slots[index] = typeof value === "function" ? (value as () => T)() : value;
      return [
        slots[index],
        (next: T | ((previous: T) => T)) => {
          slots[index] =
            typeof next === "function" ? (next as (previous: T) => T)(slots[index] as T) : next;
        },
      ];
    },
    useRef<T>(current: T) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = { current };
      return slots[index];
    },
    useCallback: <T>(callback: T) => callback,
    useEffectEvent: <T>(callback: T) => callback,
    useEffect(effect: () => () => void, dependencies: unknown[]) {
      if (dependencies.length === 0 && !mountedOnce) {
        mountedOnce = true;
        mountCleanup = effect();
      }
      if (typeof dependencies[0] === "string") pollingEffect = effect;
      if (dependencies[0] === blocker) departureEffect = effect;
      if (autosave && dependencies.length === 4 && typeof dependencies[0] === "object") {
        if (dependencies[0] === debounceDocument && dependencies[1] === debounceConflict) return;
        debounceCleanup?.();
        debounceDocument = dependencies[0];
        debounceConflict = dependencies[1];
        debounceCleanup = effect();
      }
    },
    setTimeout: (callback: () => void, delay: number) => {
      const id = ++timerId;
      timers.set(id, { at: clock + delay, callback });
      return id;
    },
    clearTimeout: (id: number) => {
      timers.delete(id);
    },
    useBlocker: (shouldBlock: typeof blocksNavigation) => {
      blocksNavigation = shouldBlock;
      return blocker;
    },
    useSession: () => ({ data: { user: { id: "user" } } }),
    subscribeProjectRealtime: () => () => {},
    isProjectRealtimeConnected: () => false,
    useInputUploads,
    useQueryClient: () => ({
      invalidateQueries: (options: { queryKey: unknown }) => {
        invalidatedQueries.push(options.queryKey);
        return Promise.resolve();
      },
    }),
    useTranslation: () => ({ t: (key: string) => key }),
    useUpdateProject: () => ({
      mutateAsync: updateProject,
      confirmUpdate: async (
        _variables: unknown,
        matches: (remote: { name: string; canvasData: unknown }) => boolean,
      ) =>
        matches(
          await (readProject?.() ?? Promise.resolve({ name: initialTitle, canvasData: initial })),
        ),
    }),
    promptFirstPurchase: async () => {
      events.push("gate");
      return gate();
    },
    useConfirm: () => confirm,
    useCostLabel: () => String,
    quoteNodeFlowRequest,
    compactNodeFlowRun,
    prepareNodeFlowImageEdit,
    submitNodeFlowImageEdit: submitTask,
    submitImageTask: submitTask,
    submitVideoTask: submitTask,
    toast: {
      error: (message: string) => {
        events.push("error");
        errors.push(message);
      },
      info: (message: string) => {
        events.push("info");
        infos.push(message);
      },
    },
    quietApi: {
      api: {
        "generation-tasks": {
          status: {
            $post: async ({ json }: { json: { taskIds: string[] } }) => {
              polledIds.push(json.taskIds);
              return { json: async () => ({ success: true, data: { tasks: statusTasks } }) };
            },
          },
          cancel: {
            $post: async ({ json }: { json: { taskIds: string[] } }) => {
              cancelRequests.push(json.taskIds);
              return { json: () => cancel(json.taskIds) };
            },
          },
        },
      },
    },
    interpretNodeFlowCancelTasks,
    markNodeFlowRunCancelRequested,
    readNodeFlowBatchResultMode,
    runWithSaveTimeout: (operation: Promise<unknown>, timeoutMs: number) => {
      saveTimeoutRequests.push(timeoutMs);
      return runWithSaveTimeout(operation, saveTimeoutMs ?? timeoutMs);
    },
    CanvasSaveTimeoutError,
    ApiError,
    getApiKeyNeed,
    getDesktopAiNeed,
    isDesktopCloud: () => false,
    refreshDesktopBalance: () => {},
    nodeFlowDocumentSchema,
    createCanvasSaveQueue,
    createNodeFlowSaveRetry,
    equalNodeFlowSaveSnapshot,
    rebaseFlowResults,
    saveBeforeCanvasDeparture,
    applySettledNodeFlowTask,
    openNodeFlowDocument,
    settleNodeFlowLayout,
    beginNodeFlowRun,
    createNodeFlowNode,
    getNodeFlowRun,
    createNodeFlowSubmission: createRun,
    editIdleNodeFlow,
    failNodeFlowSubmission,
    isNodeFlowRunActive,
    restoreNodeFlowDocument,
  };
  const hook = runInNewContext(`${hookSource}; useNodeFlow`, globals) as typeof useNodeFlow;
  const render = (paused = false) => {
    cursor = 0;
    return hook(projectId, initial, initialTitle, { billingEnabled, paused, server });
  };
  render();
  return {
    render,
    unmount: () => {
      mountCleanup?.();
      debounceCleanup?.();
    },
    snapshots,
    savedTitles,
    advance: (milliseconds: number) => {
      const target = clock + milliseconds;
      for (;;) {
        const next = [...timers]
          .filter(([, timer]) => timer.at <= target)
          .sort((a, b) => a[1].at - b[1].at)[0];
        if (!next) break;
        timers.delete(next[0]);
        clock = next[1].at;
        next[1].callback();
      }
      clock = target;
    },
    blocksNavigation: () =>
      blocksNavigation({
        currentLocation: { pathname: "/flows/a" },
        nextLocation: { pathname: "/flows" },
      }),
    submittedKeys,
    submittedCaps,
    submittedInputs,
    events,
    errors,
    infos,
    polledIds,
    cancelRequests,
    invalidatedQueries,
    saveTimeoutRequests,
    depart: () => {
      blocker.state = "blocked";
      render();
      return departureEffect?.();
    },
    poll: async () => {
      render();
      const cleanup = pollingEffect?.();
      await flush();
      cleanup?.();
    },
  };
}

export const flush = () => new Promise(setImmediate);
