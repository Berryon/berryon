import { randomUUID } from "node:crypto";
import {
  constants,
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
  statfsSync,
  statSync,
} from "node:fs";
import path from "node:path";

export class DatabaseOpenError extends Error {
  constructor(cause: unknown) {
    super("Berryon could not open the workspace database.", { cause });
  }
}

function backupsDir(pgdata: string) {
  return path.join(path.dirname(pgdata), "database-backups");
}

function snapshots(pgdata: string) {
  const root = backupsDir(pgdata);
  if (!existsSync(root)) return [];
  return readdirSync(root, { withFileTypes: true })
    .filter(
      (entry) => entry.isDirectory() && /^\d{13}-(startup|upgrade)-[a-f0-9-]{36}$/.test(entry.name),
    )
    .map((entry) => entry.name)
    .sort()
    .reverse();
}

export function latestBackup(pgdata: string) {
  return snapshots(pgdata)[0];
}

function copyDatabase(source: string, target: string) {
  const files = readdirSync(source, { recursive: true, withFileTypes: true });
  let bytes = 0;
  for (const file of files) {
    if (file.isDirectory()) continue;
    if (!file.isFile()) throw new Error("Unexpected database file type");
    bytes += statSync(path.join(file.parentPath, file.name)).size;
  }
  const disk = statfsSync(path.dirname(target));
  if (disk.bavail * disk.bsize < bytes + 128 * 1024 * 1024)
    throw new Error("Not enough free disk space.");
  mkdirSync(target, { mode: 0o700 });
  for (const file of files) {
    const from = path.join(file.parentPath, file.name);
    const relative = path.relative(source, from);
    if (relative === "postmaster.pid") continue;
    const to = path.join(target, relative);
    if (file.isDirectory()) mkdirSync(to, { recursive: true });
    else copyFileSync(from, to, constants.COPYFILE_FICLONE);
  }
}

export function backupDatabase(pgdata: string, kind: "upgrade" | "startup") {
  const root = backupsDir(pgdata);
  const name = `${Date.now()}-${kind}-${randomUUID()}`;
  const staging = path.join(root, `.${name}`);
  try {
    mkdirSync(root, { recursive: true, mode: 0o700 });
    for (const leftover of readdirSync(root)) {
      if (/^\.\d{13}-(startup|upgrade)-[a-f0-9-]{36}$/.test(leftover))
        rmSync(path.join(root, leftover), { recursive: true, force: true });
    }
    copyDatabase(pgdata, staging);
    renameSync(staging, path.join(root, name));
    const keep = kind === "upgrade" ? 1 : 3;
    for (const previous of snapshots(pgdata)
      .filter((item) => item.includes(`-${kind}-`))
      .slice(keep)) {
      rmSync(path.join(root, previous), { recursive: true });
    }
  } catch (error) {
    console.warn("[Desktop] Database backup skipped", error);
    try {
      rmSync(staging, { recursive: true, force: true });
    } catch (cleanupError) {
      console.warn(cleanupError);
    }
  }
}

export function restoreDatabase(pgdata: string, name: string) {
  if (!name || latestBackup(pgdata) !== name)
    throw new Error("The backup has changed. Reopen Berryon.");
  const staging = `${pgdata}.restore-${randomUUID()}`;
  const damaged = `${pgdata}.damaged-${Date.now()}-${randomUUID()}`;
  try {
    copyDatabase(path.join(backupsDir(pgdata), name), staging);
    if (!existsSync(path.join(staging, "PG_VERSION"))) throw new Error("The backup is incomplete.");
    const hadOriginal = existsSync(pgdata);
    if (hadOriginal) renameSync(pgdata, damaged);
    try {
      renameSync(staging, pgdata);
    } catch (error) {
      if (hadOriginal) renameSync(damaged, pgdata);
      throw error;
    }
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}
