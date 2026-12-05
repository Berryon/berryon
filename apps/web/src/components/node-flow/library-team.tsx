import {
  ArrowsOutSimpleIcon,
  FolderSimpleIcon,
  MagnifyingGlassIcon,
  PencilLineIcon,
  PlusIcon,
  StarIcon,
  TrashIcon,
  UploadSimpleIcon,
  UsersThreeIcon,
  XIcon,
} from "@phosphor-icons/react";
import type { TeamMemberSummary, TeamRole, TeamSummary } from "@repo/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { AssetUploadInput, useAssetUpload } from "@/components/assets/asset-upload";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCopyAssetToCanvas } from "@/hooks/use-assets";
import { quietApi, unwrap } from "@/lib/api";
import { libraryCopiedMedia } from "./library-insert";
import { TeamCreateDialog, TeamMembersDialog } from "./library-team-dialogs";
import type { InsertNodeFlowLibraryMedia, NodeFlowLibraryAsset } from "./library-types";
import { nodeFlowWheelGuard } from "./wheel-guard";

interface TeamFolder {
  id: string;
  name: string;
  parentId: string | null;
}

interface TeamTabProps {
  ownerId: string;
  projectId: string;
  disabled: boolean;
  onInsert: InsertNodeFlowLibraryMedia;
}

function teamRoleLabel(t: (key: string) => string, role: TeamRole) {
  if (role === "owner") return t("library.teamOwner");
  if (role === "editor") return t("library.teamEditor");
  return t("library.teamViewer");
}

/**
 * Team library surface: team switcher, create team, members/invites, team folders, asset grid,
 * upload, favorite/delete and insert-to-canvas. The personal tab stays unchanged; all requests
 * here carry an explicit teamId so the API can enforce membership and roles.
 */
export function NodeFlowLibraryTeam({ ownerId, projectId, disabled, onInsert }: TeamTabProps) {
  const { t } = useTranslation("nodeFlow");
  const client = useQueryClient();
  const [teamId, setTeamId] = useState<string | null>(null);
  const [folderId, setFolderId] = useState<string | null | undefined>(undefined);
  const [search, setSearch] = useState("");
  const [creatingTeam, setCreatingTeam] = useState(false);
  const [teamName, setTeamName] = useState("");
  const [teamError, setTeamError] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [folderName, setFolderName] = useState("");
  const [folderError, setFolderError] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"editor" | "viewer">("viewer");
  const [inviteError, setInviteError] = useState(false);
  const [insertingId, setInsertingId] = useState<string | null>(null);
  const [movingFolder, setMovingFolder] = useState<TeamFolder | null>(null);
  const [moveTarget, setMoveTarget] = useState<string>("");

  const teams = useQuery({
    queryKey: ["teams", "list", ownerId],
    retry: false,
    queryFn: async () => {
      const data = (await unwrap(quietApi.api.teams.list.$post({ json: {} }))) as unknown as {
        items: TeamSummary[];
      };
      return data.items;
    },
  });
  const items: TeamSummary[] = teams.data ?? [];
  useEffect(() => {
    if (teamId && items.some((team) => team.id === teamId)) return;
    setTeamId(items[0]?.id ?? null);
  }, [items, teamId]);
  const team = items.find((entry) => entry.id === teamId) ?? null;
  const canWrite = team !== null && team.role !== "viewer";
  const isOwner = team?.role === "owner";

  const folders = useQuery({
    queryKey: ["asset-folders", "team-library", teamId],
    enabled: teamId !== null,
    retry: false,
    queryFn: async () => {
      if (!teamId) return [] as TeamFolder[];
      return unwrap(quietApi.api.assets.folders.list.$post({ json: { teamId } }));
    },
  });
  const teamFolders: TeamFolder[] = folders.data ?? [];

  const assets = useQuery({
    queryKey: ["team-library-assets", teamId, folderId, search.trim()],
    enabled: teamId !== null,
    retry: false,
    queryFn: async () => {
      if (!teamId) return [] as NodeFlowLibraryAsset[];
      const json: Record<string, unknown> = { teamId, limit: 100 };
      if (folderId !== undefined) json.folderId = folderId;
      if (search.trim()) json.search = search.trim();
      const data = await unwrap(quietApi.api.assets.list.$post({ json } as never));
      return (data.items as NodeFlowLibraryAsset[]).filter(
        (asset) => asset.type === "image" || asset.type === "video",
      );
    },
  });
  const teamAssets: NodeFlowLibraryAsset[] = assets.data ?? [];

  const members = useQuery({
    queryKey: ["teams", "members", teamId],
    enabled: membersOpen && teamId !== null,
    retry: false,
    queryFn: async () => {
      if (!teamId) return [] as TeamMemberSummary[];
      const data = await unwrap(quietApi.api.teams.members.list.$post({ json: { teamId } }));
      return data.items;
    },
  });

  const upload = useAssetUpload({
    teamId: teamId ?? undefined,
    scopeKey: `team-library:${ownerId}:${teamId ?? ""}`,
    onUploaded: async (uploaded) => {
      // The upload API always creates unfiled team assets, so file them into the folder the
      // user is currently browsing (if any) before refreshing the grid.
      if (teamId && folderId !== undefined && uploaded.id) {
        await unwrap(
          quietApi.api.assets.update.$post({ json: { teamId, assetId: uploaded.id, folderId } }),
        ).catch((error) => {
          console.error("[Team Library] Upload filing failed", error);
          toast.error(t("library.archiveFailed"));
          return null;
        });
      }
      await client.invalidateQueries({ queryKey: ["team-library-assets"] });
    },
  });
  const copy = useCopyAssetToCanvas({ quiet: true });

  const invalidateTeamAssets = () =>
    client.invalidateQueries({ queryKey: ["team-library-assets"] });

  const createTeam = async () => {
    const name = teamName.trim();
    if (!name) return;
    setTeamError(false);
    try {
      const created = await unwrap(quietApi.api.teams.create.$post({ json: { name } }));
      setCreatingTeam(false);
      setTeamName("");
      await client.invalidateQueries({ queryKey: ["teams", "list", ownerId] });
      setTeamId(created.id);
    } catch {
      setTeamError(true);
    }
  };

  const createFolder = async () => {
    const name = folderName.trim();
    if (!name || !teamId) return;
    setFolderError(false);
    try {
      await unwrap(
        quietApi.api.assets.folders.create.$post({
          json: { teamId, name, parentId: folderId ?? null },
        }),
      );
      setCreatingFolder(false);
      setFolderName("");
      await folders.refetch();
    } catch {
      setFolderError(true);
    }
  };

  const invite = async () => {
    const email = inviteEmail.trim();
    if (!email || !teamId) return;
    setInviteError(false);
    try {
      await unwrap(
        quietApi.api.teams.members.add.$post({ json: { teamId, email, role: inviteRole } }),
      );
      setInviteEmail("");
      await Promise.all([
        members.refetch(),
        client.invalidateQueries({ queryKey: ["teams", "list", ownerId] }),
      ]);
    } catch {
      setInviteError(true);
    }
  };

  const removeMember = async (userId: string) => {
    if (!teamId) return;
    try {
      await unwrap(quietApi.api.teams.members.remove.$post({ json: { teamId, userId } }));
      await Promise.all([
        members.refetch(),
        client.invalidateQueries({ queryKey: ["teams", "list", ownerId] }),
      ]);
    } catch {
      toast.error(t("library.teamRemoveMemberFailed"));
    }
  };

  const toggleFavorite = async (asset: NodeFlowLibraryAsset) => {
    if (!teamId || !canWrite) return;
    try {
      await unwrap(
        quietApi.api.assets.update.$post({
          json: { teamId, assetId: asset.id, isFavorite: !asset.isFavorite },
        }),
      );
      await invalidateTeamAssets();
    } catch {
      toast.error(t("library.favoriteFailed"));
    }
  };

  const deleteAsset = async (asset: NodeFlowLibraryAsset) => {
    if (!teamId || !canWrite) return;
    if (!window.confirm(`${t("library.teamDeleteAsset")}: ${asset.title}?`)) return;
    try {
      await unwrap(quietApi.api.assets.delete.$post({ json: { teamId, assetIds: [asset.id] } }));
      await invalidateTeamAssets();
    } catch {
      toast.error(t("library.teamDeleteTeamFailed"));
    }
  };

  const renameFolder = async (folder: TeamFolder) => {
    if (!teamId) return;
    const name = window.prompt(t("library.renameFolder"), folder.name)?.trim();
    if (!name || name === folder.name) return;
    try {
      await unwrap(
        quietApi.api.assets.folders.update.$post({ json: { teamId, folderId: folder.id, name } }),
      );
      await folders.refetch();
    } catch {
      toast.error(t("library.folderRenameFailed"));
    }
  };

  const deleteFolder = async (folder: TeamFolder) => {
    if (!teamId) return;
    if (!window.confirm(t("library.actions.delete") + ": " + folder.name + "?")) return;
    try {
      await unwrap(
        quietApi.api.assets.folders.delete.$post({ json: { teamId, folderId: folder.id } }),
      );
      if (folderId === folder.id) setFolderId(undefined);
      await Promise.all([folders.refetch(), invalidateTeamAssets()]);
    } catch {
      toast.error(t("library.teamDeleteFolderFailed"));
    }
  };

  const deleteTeam = async () => {
    if (!team) return;
    if (!window.confirm(t("library.teamDelete") + ": " + team.name + "?")) return;
    try {
      await unwrap(quietApi.api.teams.delete.$post({ json: { teamId: team.id } }));
      setTeamId(null);
      setFolderId(undefined);
      await client.invalidateQueries({ queryKey: ["teams", "list", ownerId] });
    } catch {
      toast.error(t("library.teamDeleteTeamFailed"));
    }
  };

  const isFolderDescendant = (folder: TeamFolder, ancestorId: string): boolean => {
    let current: TeamFolder | undefined = folder;
    const seen = new Set<string>();
    while (current?.parentId && !seen.has(current.id)) {
      if (current.parentId === ancestorId) return true;
      seen.add(current.id);
      const parentId: string = current.parentId;
      current = teamFolders.find((entry) => entry.id === parentId);
    }
    return false;
  };

  const moveFolder = async () => {
    if (!teamId || !movingFolder) return;
    const parentId = moveTarget === "" ? null : moveTarget;
    try {
      await unwrap(
        quietApi.api.assets.folders.update.$post({
          json: { teamId, folderId: movingFolder.id, parentId },
        }),
      );
      setMovingFolder(null);
      setMoveTarget("");
      await folders.refetch();
    } catch {
      toast.error(t("library.folderMoveFailed"));
    }
  };

  const moveAsset = async (asset: NodeFlowLibraryAsset, nextFolderId: string | null) => {
    if (!teamId) return;
    try {
      await unwrap(
        quietApi.api.assets.update.$post({
          json: { teamId, assetId: asset.id, folderId: nextFolderId },
        }),
      );
      await invalidateTeamAssets();
    } catch {
      toast.error(t("library.actions.failed"));
    }
  };

  const folderDepth = (folder: TeamFolder): number => {
    let depth = 0;
    let current: TeamFolder | undefined = folder;
    const seen = new Set<string>();
    while (current?.parentId && !seen.has(current.id)) {
      seen.add(current.id);
      const parent: TeamFolder | undefined = teamFolders.find(
        (entry) => entry.id === current?.parentId,
      );
      if (!parent) break;
      depth += 1;
      current = parent;
    }
    return Math.min(depth, 6);
  };

  const insert = async (asset: NodeFlowLibraryAsset) => {
    if (!teamId || insertingId) return;
    setInsertingId(asset.id);
    try {
      const response = await copy.mutateAsync({ assetId: asset.id, projectId, teamId });
      const copied = libraryCopiedMedia(response);
      if (!onInsert(copied.type, copied.media, asset.title)) {
        throw new Error("library.insertRejected");
      }
    } catch {
      toast.error(t("library.teamInsertFailed"));
    } finally {
      setInsertingId(null);
    }
  };

  return (
    <div ref={nodeFlowWheelGuard} className="nf-library-team">
      <div className="nf-library-team-toolbar">
        <select
          className="nf-library-team-select"
          aria-label={t("library.teamSelect")}
          value={teamId ?? ""}
          disabled={teams.isLoading || items.length === 0}
          onChange={(event) => {
            setTeamId(event.target.value || null);
            setFolderId(undefined);
            setSearch("");
          }}
        >
          {items.length === 0 && <option value="">{t("library.teamSelect")}</option>}
          {items.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.name}
            </option>
          ))}
        </select>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t("library.teamNew")}
          title={t("library.teamNew")}
          onClick={() => setCreatingTeam(true)}
        >
          <PlusIcon />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t("library.teamMembers")}
          title={t("library.teamMembers")}
          disabled={!teamId}
          onClick={() => setMembersOpen(true)}
        >
          <UsersThreeIcon />
        </Button>
        {team && isOwner && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t("library.teamDelete")}
            title={t("library.teamDelete")}
            onClick={() => void deleteTeam()}
          >
            <TrashIcon />
          </Button>
        )}
        {team && <span className="nf-library-team-role">{teamRoleLabel(t, team.role)}</span>}
      </div>

      {teams.isLoading && (
        <p className="nf-library-status" role="status">
          {t("library.loading")}
        </p>
      )}
      {teams.isError && (
        <div className="nf-library-status">
          <span role="alert">{t("library.teamLoadFailed")}</span>
          <Button type="button" variant="ghost" size="sm" onClick={() => void teams.refetch()}>
            {t("library.retry")}
          </Button>
        </div>
      )}
      {!teams.isLoading && !teams.isError && items.length === 0 && (
        <div className="nf-library-status">
          <span>{t("library.teamEmpty")}</span>
          <Button type="button" variant="ghost" size="sm" onClick={() => setCreatingTeam(true)}>
            {t("library.teamCreate")}
          </Button>
        </div>
      )}

      {team && (
        <>
          {!canWrite && (
            <p className="nf-library-status" role="status">
              {t("library.teamReadOnly")}
            </p>
          )}
          <div className="nf-library-search">
            <MagnifyingGlassIcon aria-hidden />
            <Input
              value={search}
              maxLength={255}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t("library.search")}
              aria-label={t("library.search")}
            />
          </div>
          <div className="nf-library-team-actions">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled || !canWrite}
              onClick={() => setCreatingFolder(true)}
            >
              <FolderSimpleIcon />
              {t("library.teamNewFolder")}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled || !canWrite || upload.isUploading}
              onClick={() => upload.openFilePicker()}
            >
              <UploadSimpleIcon />
              {t("library.teamUpload")}
            </Button>
          </div>
          {upload.uploadProgress && (
            <p className="nf-library-status" role="status">
              {t("library.uploadProgress", upload.uploadProgress)}
            </p>
          )}
          {upload.failedFiles.length > 0 && (
            <p className="nf-library-error" role="alert">
              {t("library.uploadFailedCount", { count: upload.failedFiles.length })}
            </p>
          )}
          {creatingFolder && (
            <form
              className="nf-library-team-create"
              onSubmit={(event) => {
                event.preventDefault();
                void createFolder();
              }}
            >
              <Input
                value={folderName}
                maxLength={100}
                autoFocus
                aria-label={t("library.folderName")}
                placeholder={t("library.folderName")}
                onChange={(event) => setFolderName(event.target.value)}
              />
              <Button type="submit" size="sm" disabled={!folderName.trim()}>
                {t("library.teamCreateFolder")}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setCreatingFolder(false)}
              >
                {t("library.cancel")}
              </Button>
            </form>
          )}
          {folderError && (
            <p className="nf-library-error" role="alert">
              {t("library.teamCreateFolderFailed")}
            </p>
          )}
          <div className="nf-library-team-folders" role="listbox" aria-label={t("library.folders")}>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-pressed={folderId === undefined}
              onClick={() => setFolderId(undefined)}
            >
              <FolderSimpleIcon />
              {t("library.teamFolderAll")}
            </Button>
            {folders.isLoading && (
              <span className="nf-library-status" role="status">
                {t("library.loading")}
              </span>
            )}
            {folders.isError && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => void folders.refetch()}
              >
                {t("library.retry")}
              </Button>
            )}
            {teamFolders.map((folder) => (
              <span
                key={folder.id}
                className="nf-library-team-folder-row"
                style={{ paddingLeft: folderDepth(folder) * 10 }}
              >
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-pressed={folderId === folder.id}
                  onClick={() => setFolderId(folder.id)}
                >
                  <FolderSimpleIcon />
                  {folder.name}
                </Button>
                {canWrite && (
                  <>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={t("library.renameFolder")}
                      title={t("library.renameFolder")}
                      onClick={() => void renameFolder(folder)}
                    >
                      <PencilLineIcon />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={t("library.teamMoveFolder")}
                      title={t("library.teamMoveFolder")}
                      onClick={() => {
                        setMovingFolder(folder);
                        setMoveTarget("");
                      }}
                    >
                      <ArrowsOutSimpleIcon />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={t("library.actions.delete")}
                      title={t("library.actions.delete")}
                      onClick={() => void deleteFolder(folder)}
                    >
                      <XIcon />
                    </Button>
                  </>
                )}
              </span>
            ))}
          </div>
          {movingFolder && (
            <form
              className="nf-library-team-create"
              onSubmit={(event) => {
                event.preventDefault();
                void moveFolder();
              }}
            >
              <select
                className="nf-library-team-select"
                aria-label={t("library.teamMoveFolder")}
                value={moveTarget}
                onChange={(event) => setMoveTarget(event.target.value)}
              >
                <option value="">{t("library.teamFolderAll")}</option>
                {teamFolders
                  .filter(
                    (folder) =>
                      folder.id !== movingFolder.id && !isFolderDescendant(folder, movingFolder.id),
                  )
                  .map((folder) => (
                    <option key={folder.id} value={folder.id}>
                      {folder.name}
                    </option>
                  ))}
              </select>
              <Button type="submit" size="sm">
                {t("library.confirm")}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setMovingFolder(null);
                  setMoveTarget("");
                }}
              >
                {t("library.cancel")}
              </Button>
            </form>
          )}
          <div className="nf-library-items">
            {assets.isLoading && (
              <p className="nf-library-status" role="status">
                {t("library.loading")}
              </p>
            )}
            {assets.isError && (
              <div className="nf-library-status">
                <span role="alert">{t("library.loadFailed")}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void assets.refetch()}
                >
                  {t("library.retry")}
                </Button>
              </div>
            )}
            {teamAssets.map((asset) => (
              <div key={asset.id} className="nf-library-team-asset">
                <button
                  type="button"
                  className="nf-library-team-thumb"
                  aria-label={t("library.insertAsset", { title: asset.title })}
                  disabled={disabled || insertingId !== null}
                  onClick={() => void insert(asset)}
                >
                  <CdnImage src={asset.r2Url} alt="" loading="lazy" />
                  <span>{asset.title}</span>
                </button>
                <div className="nf-library-team-asset-actions">
                  <select
                    className="nf-library-team-asset-folder"
                    aria-label={t("library.chooseMoveFolder")}
                    value={asset.folderId ?? ""}
                    disabled={disabled || !canWrite}
                    onChange={(event) => void moveAsset(asset, event.target.value || null)}
                  >
                    <option value="">{t("library.unfiled")}</option>
                    {teamFolders.map((folder) => (
                      <option key={folder.id} value={folder.id}>
                        {folder.name}
                      </option>
                    ))}
                  </select>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={
                      asset.isFavorite ? t("library.favoriteRemove") : t("library.favoriteAdd")
                    }
                    aria-pressed={asset.isFavorite}
                    disabled={disabled || !canWrite}
                    onClick={() => void toggleFavorite(asset)}
                  >
                    <StarIcon weight={asset.isFavorite ? "fill" : "regular"} />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={disabled || !canWrite}
                    onClick={() => void deleteAsset(asset)}
                  >
                    {t("library.actions.delete")}
                  </Button>
                </div>
              </div>
            ))}
            {!assets.isLoading && !assets.isError && teamAssets.length === 0 && (
              <p className="nf-library-status" role="status">
                {t("library.teamEmptyAssets")}
              </p>
            )}
          </div>
        </>
      )}

      <AssetUploadInput inputRef={upload.inputRef} handleFiles={upload.handleFiles} />

      <TeamCreateDialog
        open={creatingTeam}
        onOpenChange={setCreatingTeam}
        name={teamName}
        onNameChange={setTeamName}
        error={teamError}
        onCreate={() => void createTeam()}
      />

      <TeamMembersDialog
        open={membersOpen}
        onOpenChange={setMembersOpen}
        teamName={team?.name ?? t("library.teamMembers")}
        isOwner={isOwner}
        members={members.data ?? []}
        loading={members.isLoading}
        error={members.isError}
        onRetry={() => void members.refetch()}
        inviteEmail={inviteEmail}
        onInviteEmailChange={setInviteEmail}
        inviteRole={inviteRole}
        onInviteRoleChange={setInviteRole}
        inviteError={inviteError}
        onInvite={() => void invite()}
        onRemove={(userId) => void removeMember(userId)}
      />
    </div>
  );
}
