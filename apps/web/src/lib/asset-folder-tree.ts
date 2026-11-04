export interface AssetFolderLike {
  id: string;
  name: string;
  parentId?: string | null;
}

export interface AssetFolderBranch<T extends AssetFolderLike = AssetFolderLike> {
  folder: T;
  children: AssetFolderBranch<T>[];
}

function folderParents<T extends AssetFolderLike>(folders: readonly T[]) {
  const byId = new Map<string, T>();
  for (const folder of folders) {
    if (!byId.has(folder.id)) byId.set(folder.id, folder);
  }
  const parents = new Map<string, string>();
  for (const folder of byId.values()) {
    if (folder.parentId && byId.has(folder.parentId)) parents.set(folder.id, folder.parentId);
  }
  const checked = new Set<string>();
  for (const folder of byId.values()) {
    const path = new Set<string>();
    let id: string | undefined = folder.id;
    while (id && !checked.has(id)) {
      if (path.has(id)) {
        parents.delete(id);
        break;
      }
      path.add(id);
      id = parents.get(id);
    }
    for (const visited of path) checked.add(visited);
  }
  return { byId, parents };
}

export function buildAssetFolderTree<T extends AssetFolderLike>(
  folders: readonly T[],
): AssetFolderBranch<T>[] {
  const { byId, parents } = folderParents(folders);
  const branches = new Map<string, AssetFolderBranch<T>>();
  for (const folder of byId.values()) branches.set(folder.id, { folder, children: [] });
  const roots: AssetFolderBranch<T>[] = [];
  for (const [id, branch] of branches) {
    const parent = branches.get(parents.get(id) ?? "");
    if (parent) parent.children.push(branch);
    else roots.push(branch);
  }
  return roots;
}

export function assetFolderPath<T extends AssetFolderLike>(
  folders: readonly T[],
  folderId: string,
): T[] {
  const { byId, parents } = folderParents(folders);
  const path: T[] = [];
  let folder = byId.get(folderId);
  while (folder) {
    path.push(folder);
    folder = byId.get(parents.get(folder.id) ?? "");
  }
  return path.reverse();
}

export function assetFolderDescendantIds(
  folders: readonly AssetFolderLike[],
  folderId: string,
): Set<string> {
  const children = new Map<string, string[]>();
  for (const folder of folders) {
    if (!folder.parentId) continue;
    const siblings = children.get(folder.parentId) ?? [];
    siblings.push(folder.id);
    children.set(folder.parentId, siblings);
  }
  const ids = new Set<string>();
  const pending = [folderId];
  while (pending.length) {
    const id = pending.pop();
    if (!id || ids.has(id)) continue;
    ids.add(id);
    pending.push(...(children.get(id) ?? []));
  }
  return ids;
}
