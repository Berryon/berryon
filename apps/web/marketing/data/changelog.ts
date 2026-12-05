import { type ChangelogEntry, type EntryModule, loadChangelogEntries } from "./changelog-loader";

export type { ChangelogEntry, ChangelogMeta, EntryModule } from "./changelog-loader";

const modules = import.meta.glob<EntryModule>("./changelog-entries/v*.ts", { eager: true });

export const changelogEntries: ChangelogEntry[] = loadChangelogEntries(modules);
