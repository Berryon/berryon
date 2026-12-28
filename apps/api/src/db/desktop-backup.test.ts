import * as fs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { backupDatabase, latestBackup, restoreDatabase } from "./desktop-backup";

vi.mock("node:fs", async (importOriginal) => {
  const original = await importOriginal<typeof fs>();
  return {
    ...original,
    statfsSync: vi.fn(original.statfsSync),
    copyFileSync: vi.fn(original.copyFileSync),
    renameSync: vi.fn(original.renameSync),
  };
});
const dirs: string[] = [];
function fixture() {
  const root = fs.mkdtempSync(path.join(tmpdir(), "berryon-snapshots-"));
  dirs.push(root);
  const pgdata = path.join(root, "pgdata");
  fs.mkdirSync(pgdata);
  const file = path.join(pgdata, "PG_VERSION");
  fs.writeFileSync(file, "18");
  fs.writeFileSync(path.join(pgdata, "postmaster.pid"), "old");
  return { root, pgdata, file, backups: path.join(root, "database-backups") };
}
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  for (const root of dirs.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});
it("keeps three startup copies and the last upgrade and preserves the original on restore", () => {
  const { root, pgdata, file, backups } = fixture();
  vi.useFakeTimers();
  for (const kind of ["upgrade", "upgrade", "startup", "startup", "startup", "startup"] as const) {
    vi.advanceTimersByTime(10);
    backupDatabase(pgdata, kind);
  }
  expect(fs.readdirSync(backups)).toHaveLength(4);
  const name = latestBackup(pgdata)!;
  expect(fs.readdirSync(path.join(backups, name))).toEqual(["PG_VERSION"]);
  fs.writeFileSync(file, "broken");
  expect(() => restoreDatabase(pgdata, "other")).toThrow();
  expect(fs.readFileSync(file, "utf8")).toBe("broken");
  restoreDatabase(pgdata, name);
  expect(fs.readFileSync(file, "utf8")).toBe("18");
  const damaged = fs.readdirSync(root).find((name) => name.startsWith("pgdata.damaged-"))!;
  expect(fs.readFileSync(path.join(root, damaged, "PG_VERSION"), "utf8")).toBe("broken");
});
it("removes a copy left behind by a crash but nothing else", () => {
  const { pgdata, backups } = fixture();
  const leftover = ".1750000000000-startup-0b0e8f8e-3f57-4a52-9d3f-2f6d1f0c9a11";
  fs.mkdirSync(path.join(backups, leftover), { recursive: true });
  fs.mkdirSync(path.join(backups, ".keep-me"));
  backupDatabase(pgdata, "startup");
  expect(fs.readdirSync(backups).sort()).toEqual([".keep-me", latestBackup(pgdata)].sort());
});

it("skips low space and never publishes a partial copy", () => {
  const { pgdata, backups } = fixture();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  backupDatabase(pgdata, "startup");
  const name = latestBackup(pgdata);
  vi.mocked(fs.statfsSync).mockReturnValueOnce({ ...fs.statfsSync(pgdata), bavail: 0 });
  backupDatabase(pgdata, "startup");
  expect(fs.readdirSync(backups)).toEqual([name]);
  vi.mocked(fs.copyFileSync).mockImplementationOnce(() => {
    throw new Error("full");
  });
  backupDatabase(pgdata, "upgrade");
  expect(fs.readdirSync(backups)).toEqual([name]);
});

it("rolls the original back if installing a restore fails", async () => {
  const { pgdata, file } = fixture();
  backupDatabase(pgdata, "startup");
  const name = latestBackup(pgdata)!;
  fs.writeFileSync(file, "damaged");
  const actual = await vi.importActual<typeof fs>("node:fs");
  vi.mocked(fs.renameSync)
    .mockImplementationOnce(actual.renameSync)
    .mockImplementationOnce(() => {
      throw new Error("rename failed");
    });
  expect(() => restoreDatabase(pgdata, name)).toThrow("rename failed");
  expect(fs.readFileSync(file, "utf8")).toBe("damaged");
  expect(latestBackup(pgdata)).toBe(name);
});
