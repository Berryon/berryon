import type { ChangelogStory } from "./changelog-story";

export type ChangelogMeta = {
  version: string;
  date: string;
  title: string;
  titleZh: string;
};

export type ChangelogEntry = {
  meta: ChangelogMeta;
  body: string;
  bodyZh: string;
  story?: ChangelogStory;
};

export type EntryModule = ChangelogEntry;

function parseVersion(version: string): number[] {
  return version
    .replace(/^v/, "")
    .split(".")
    .map((part) => Number(part) || 0);
}

function compareVersionsDesc(a: string, b: string): number {
  const partsA = parseVersion(a);
  const partsB = parseVersion(b);
  const maxLength = Math.max(partsA.length, partsB.length);

  for (let index = 0; index < maxLength; index++) {
    const diff = (partsB[index] ?? 0) - (partsA[index] ?? 0);
    if (diff !== 0) {
      return diff;
    }
  }

  return 0;
}

export function loadChangelogEntries(modules: Record<string, EntryModule>): ChangelogEntry[] {
  return Object.values(modules)
    .map((module) => ({
      meta: module.meta,
      body: module.body,
      bodyZh: module.bodyZh,
      story: module.story,
    }))
    .sort((a, b) => {
      const byDate = b.meta.date.localeCompare(a.meta.date);
      if (byDate !== 0) {
        return byDate;
      }

      return compareVersionsDesc(a.meta.version, b.meta.version);
    });
}
