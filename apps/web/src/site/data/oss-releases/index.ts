import { type ChangelogEntry, type EntryModule, loadChangelogEntries } from "../changelog-loader";

export type {
  ChangelogEntry,
  ChangelogMeta,
  EntryModule,
} from "../changelog-loader";

const modules = import.meta.glob<EntryModule>("./v*.ts", { eager: true });

export const ossReleaseEntries: ChangelogEntry[] = loadChangelogEntries(modules);
