import { useQueryClient } from "@tanstack/react-query";
import { useLayoutEffect, useReducer, useRef } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { quietApi, unwrap } from "@/lib/api";
import { downloadFile } from "@/lib/download-utils";
import {
  createLibraryAssetActions,
  type LibraryAssetActionChange,
  type LibraryAssetActionInput,
  type LibraryAssetActionScope,
  type LibraryAssetActionState,
  type NodeFlowLibraryAssetAction,
} from "./library-asset-actions";
import type { NodeFlowLibraryAsset } from "./library-types";

export type { LibraryAssetActionState, NodeFlowLibraryAssetAction } from "./library-asset-actions";
export interface LibraryAssetActions {
  state: LibraryAssetActionState | null;
  busy: boolean;
  begin: (action: NodeFlowLibraryAssetAction, asset: NodeFlowLibraryAsset) => boolean;
  submit: (input?: LibraryAssetActionInput) => Promise<void>;
  cancel: () => void;
}

export function useLibraryAssetActions({
  onChanged,
  ...scope
}: LibraryAssetActionScope & {
  onChanged: (change?: LibraryAssetActionChange) => void;
}): LibraryAssetActions {
  const client = useQueryClient();
  const { t } = useTranslation("nodeFlow");
  const [, refresh] = useReducer((value: number) => value + 1, 0);
  const live = useRef({ onChanged, client, t });
  live.current = { onChanged, client, t };
  const controller = useRef<ReturnType<typeof createLibraryAssetActions> | null>(null);
  if (!controller.current)
    controller.current = createLibraryAssetActions({
      update: (json) => unwrap(quietApi.api.assets.update.$post({ json })),
      copy: (json) => unwrap(quietApi.api.assets.copy.$post({ json })),
      remove: (json) => unwrap(quietApi.api.assets.delete.$post({ json })),
      download: (asset) => downloadFile(asset.r2Url, asset.title),
      onChanged: (change) => live.current.onChanged(change),
      refreshStorage: () => {
        void live.current.client.invalidateQueries({ queryKey: ["asset-usage"] });
      },
      onDownloaded: () => {
        toast.success(live.current.t("library.actions.downloadStarted"));
      },
      notify: refresh,
    });
  const actions = controller.current;
  actions.sync(scope);
  useLayoutEffect(() => {
    actions.mount();
    return () => actions.dispose();
  }, [actions]);
  const state = actions.snapshot();
  return {
    state,
    busy: state !== null,
    begin: (action, asset) => {
      const accepted = actions.begin(action, asset);
      if (accepted && action === "download") void actions.submit();
      return accepted;
    },
    submit: actions.submit,
    cancel: actions.cancel,
  };
}
