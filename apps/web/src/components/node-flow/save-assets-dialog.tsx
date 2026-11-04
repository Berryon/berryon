import { CheckIcon, FolderSimpleIcon, PlusIcon } from "@phosphor-icons/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSaveFromCanvas } from "@/hooks/use-assets";
import { quietApi, unwrap } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { FolderTreePicker } from "./folder-tree-picker";
import { createNodeFlowAssetSaveBatch, type NodeFlowSaveAssetItem } from "./save-assets-batch";
import { nodeFlowWheelGuard } from "./wheel-guard";

export type { NodeFlowSaveAssetItem } from "./save-assets-batch";

interface NodeFlowSaveAssetsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: readonly NodeFlowSaveAssetItem[];
  disabled?: boolean;
}

/** The parent remounts this dialog for every owner/project/opening and freezes its items. */
export function NodeFlowSaveAssetsDialog({
  open,
  onOpenChange,
  items,
  disabled = false,
}: NodeFlowSaveAssetsDialogProps) {
  const { t } = useTranslation("nodeFlow");
  const client = useQueryClient();
  const { data: session, isPending: sessionPending } = useSession();
  const ownerId = !sessionPending && session?.user.id ? session.user.id : null;
  const [batch] = useState(() => createNodeFlowAssetSaveBatch(items));
  const [tab, setTab] = useState("personal");
  const [folderId, setFolderId] = useState<string | null | undefined>(undefined);
  const [creating, setCreating] = useState(false);
  const [folderName, setFolderName] = useState("");
  const [creatingPending, setCreatingPending] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const createLock = useRef(false);
  const createEpoch = useRef(0);
  const live = useRef({ mounted: true, open, ownerId, disabled });
  live.current = { ...live.current, open, ownerId, disabled };
  const saveAsset = useSaveFromCanvas({ showToast: false });
  const folders = useQuery({
    queryKey: ["asset-folders", "node-flow-save", ownerId],
    enabled: open && ownerId !== null,
    retry: false,
    queryFn: ({ signal }) =>
      unwrap(quietApi.api.assets.folders.initialize.$post({ json: {} }, { init: { signal } })),
  });
  useEffect(() => {
    live.current.mounted = true;
    return () => {
      live.current.mounted = false;
      ++createEpoch.current;
    };
  }, []);
  useEffect(() => {
    if (!open) batch.stop();
  }, [batch, open]);
  const current = (owner: string | null) =>
    Boolean(
      owner &&
        live.current.mounted &&
        live.current.open &&
        live.current.ownerId === owner &&
        !live.current.disabled,
    );
  const changeOpen = (next: boolean) => {
    if (!next) {
      batch.stop();
      ++createEpoch.current;
    }
    onOpenChange(next);
  };
  const cancelCreate = () => {
    ++createEpoch.current;
    setCreating(false);
    setFolderName("");
  };
  const createFolder = async () => {
    const name = folderName.trim();
    if (!name || createLock.current || !current(ownerId)) return;
    createLock.current = true;
    setCreatingPending(true);
    const epoch = ++createEpoch.current;
    try {
      const folder = await unwrap(quietApi.api.assets.folders.create.$post({ json: { name } }));
      if (!current(ownerId) || epoch !== createEpoch.current) return;
      client.setQueryData<typeof folders.data>(
        ["asset-folders", "node-flow-save", ownerId],
        (previous) => [folder, ...(previous ?? [])],
      );
      void client.invalidateQueries({ queryKey: ["asset-folders"] });
      setCreating(false);
      setFolderName("");
    } catch {
      if (current(ownerId) && epoch === createEpoch.current)
        toast.error(t("saveAssets.createFailed"));
    } finally {
      createLock.current = false;
      if (live.current.mounted) setCreatingPending(false);
    }
  };
  const save = async () => {
    if (!validFolder || folderId === undefined || tab !== "personal" || !current(ownerId)) return;
    setSaving(true);
    setFailed(false);
    const result = await batch.save(folderId, (input) => {
      if (!current(ownerId)) {
        batch.stop();
        throw new Error("Asset save dialog closed");
      }
      return saveAsset.mutateAsync(input);
    });
    if (!current(ownerId) || !result) return;
    setSaving(false);
    if (result.status === "saved") {
      toast.success(t("saveAssets.saved"));
      changeOpen(false);
    } else if (result.status === "failed" || result.status === "folder-mismatch") {
      setFailed(true);
    }
  };
  const unavailable = disabled || !ownerId || saving || creatingPending;
  const hasSaved = batch.completed.length > 0;
  const folderItems = ownerId && folders.isSuccess ? folders.data : [];
  const validFolder =
    folders.isSuccess &&
    (folderId === null || folderItems.some((folder) => folder.id === folderId));
  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent
        ref={nodeFlowWheelGuard}
        hideCloseButton
        srDescription={t("saveAssets.description")}
        className="nodrag nowheel flex h-[492px] w-[360px] max-w-[calc(100vw-32px)] flex-col gap-0 rounded-2xl p-5"
        onEscapeKeyDown={(event) => {
          if (creating) {
            event.preventDefault();
            cancelCreate();
          }
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <DialogTitle className="flex items-center gap-2 text-base font-semibold">
            <FolderSimpleIcon aria-hidden className="size-4" />
            {t("saveAssets.title")}
          </DialogTitle>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 gap-1 px-1 text-xs text-muted-foreground"
            disabled={unavailable || hasSaved || tab !== "personal" || creating}
            onClick={() => setCreating(true)}
          >
            <PlusIcon aria-hidden className="size-3" />
            {t("saveAssets.newFolder")}
          </Button>
        </div>
        <Tabs value={tab} onValueChange={setTab} className="mt-4 flex min-h-0 flex-1 flex-col">
          <TabsList className="h-9 w-full rounded-2xl">
            <TabsTrigger value="personal" disabled={saving} className="h-7 flex-1 rounded-xl">
              {t("saveAssets.personal")}
            </TabsTrigger>
            <TabsTrigger value="team" disabled={saving} className="h-7 flex-1 rounded-xl">
              {t("saveAssets.team")}
            </TabsTrigger>
          </TabsList>
          <TabsContent value="personal" className="min-h-0 flex-1 overflow-y-auto pt-2">
            {creating && (
              <form
                className="mb-2 flex items-center gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  void createFolder();
                }}
              >
                <FolderSimpleIcon aria-hidden className="ml-2 size-5 shrink-0" />
                <Input
                  autoFocus
                  value={folderName}
                  maxLength={100}
                  aria-label={t("saveAssets.folderName")}
                  placeholder={t("saveAssets.folderName")}
                  disabled={unavailable}
                  onChange={(event) => setFolderName(event.target.value)}
                  className="h-8 min-w-0 rounded-md px-2 text-sm"
                />
                <Button
                  type="submit"
                  size="icon"
                  className="size-8 shrink-0"
                  disabled={unavailable || !folderName.trim()}
                  aria-label={t("saveAssets.createFolder")}
                >
                  <CheckIcon aria-hidden className="size-4" />
                </Button>
              </form>
            )}
            {(sessionPending || folders.isPending) && (
              <p className="py-4 text-sm text-muted-foreground">{t("saveAssets.foldersLoading")}</p>
            )}
            {folders.isError && (
              <div className="flex items-center gap-2 py-3 text-sm">
                <span role="alert">{t("saveAssets.foldersFailed")}</span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => void folders.refetch()}
                >
                  {t("saveAssets.retry")}
                </Button>
              </div>
            )}
            <FolderTreePicker
              folders={folderItems}
              value={folderId}
              onChange={setFolderId}
              disabled={unavailable || hasSaved || !folders.isSuccess}
              unfiledLabel={t("saveAssets.unfiled")}
            />
          </TabsContent>
          <TabsContent value="team" className="flex-1 py-6 text-sm text-muted-foreground">
            {t("saveAssets.teamUnavailable")}
          </TabsContent>
        </Tabs>
        {failed && (
          <p role="alert" className="mt-2 text-xs text-destructive">
            {t(batch.completed.length ? "saveAssets.partialFailure" : "saveAssets.saveFailed", {
              count: batch.completed.length,
              total: batch.size,
            })}
          </p>
        )}
        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={() => changeOpen(false)}>
            {t("saveAssets.cancel")}
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={
              unavailable || tab !== "personal" || !validFolder || creating || batch.size === 0
            }
            onClick={() => void save()}
          >
            {t(saving ? "saveAssets.saving" : "saveAssets.save")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
