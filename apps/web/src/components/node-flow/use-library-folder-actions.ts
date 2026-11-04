import { useQueryClient } from "@tanstack/react-query";
import { useLayoutEffect, useReducer, useRef } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { quietApi, unwrap } from "@/lib/api";
import type { AssetFolderLike } from "@/lib/asset-folder-tree";
import { fetchAsBlob, triggerBlobDownload } from "@/lib/download-utils";
import { createLibraryFolderActions, type LibraryFolderAction } from "./library-folder-actions";
import { prepareLibraryFolderDownload } from "./library-folder-download";
import { isLibraryOwnerQuery } from "./library-folder-rename";

export function useLibraryFolderActions({
  ownerId,
  scopeKey,
  disabled,
  onCopied,
}: {
  ownerId: string;
  scopeKey: string;
  disabled: boolean;
  onCopied: (folderId: string, parentId: string) => void;
}) {
  const client = useQueryClient();
  const { t } = useTranslation("nodeFlow");
  const [, refresh] = useReducer((value: number) => value + 1, 0);
  const live = useRef({ onCopied, t });
  live.current = { onCopied, t };
  const controller = useRef<ReturnType<typeof createLibraryFolderActions> | null>(null);
  if (!controller.current)
    controller.current = createLibraryFolderActions({
      copy: (json) => unwrap(quietApi.api.assets.folders.copy.$post({ json })),
      remove: (json) => unwrap(quietApi.api.assets.folders["delete-tree"].$post({ json })),
      download: async (folder, signal) => {
        const contents = await unwrap(
          quietApi.api.assets.folders.contents.$post(
            { json: { folderId: folder.id } },
            { init: { signal } },
          ),
        );
        return prepareLibraryFolderDownload({
          folderName: folder.name,
          assets: contents.assets,
          fetchBlob: fetchAsBlob,
          signal,
        });
      },
      onDownload: (file) => {
        triggerBlobDownload(file.blob, file.fileName);
        toast.success(live.current.t("library.actions.downloadStarted"));
      },
      onCopied: (folderId, parentId) => live.current.onCopied(folderId, parentId),
      onSettled: (settledOwner) => {
        void client.invalidateQueries({
          predicate: (query) => isLibraryOwnerQuery(query.queryKey, settledOwner),
        });
        void client.invalidateQueries({ queryKey: ["asset-usage"] });
      },
      notify: refresh,
    });
  const actions = controller.current;
  actions.sync({ ownerId, scopeKey, disabled });
  useLayoutEffect(() => {
    actions.mount();
    return () => actions.dispose();
  }, [actions]);
  return {
    ...actions.snapshot(),
    begin: (action: LibraryFolderAction, folder: AssetFolderLike) => {
      const accepted = actions.begin(action, folder);
      if (accepted && action === "download") void actions.submit();
      return accepted;
    },
    resume: actions.resume,
    cancel: actions.cancel,
    submit: actions.submit,
  };
}

export type LibraryFolderActions = ReturnType<typeof useLibraryFolderActions>;
