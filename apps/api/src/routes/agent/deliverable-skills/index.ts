import { readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { extname } from "node:path";
import type { DeliverableSkillDefinition } from "@repo/shared";

export type DeliverableSkillRegistration = Omit<
  DeliverableSkillDefinition,
  "version" | "snapshotVersion"
>;

// Load trusted, repository-owned recipe modules at startup. tsx runs the .ts modules;
// tsc emits sibling .js files for consumers of the compiled package.
export function loadDeliverableSkills(moduleUrl = import.meta.url): DeliverableSkillRegistration[] {
  const directory = new URL(".", moduleUrl);
  const requireModule = createRequire(moduleUrl);
  const suffix = `.skill${extname(new URL(moduleUrl).pathname)}`;
  const files = readdirSync(directory)
    .filter((name) => name.endsWith(suffix))
    .sort();
  return files.map((name) => {
    const definition = requireModule(`./${name}`).default as
      | DeliverableSkillRegistration
      | undefined;
    if (!definition || name !== `${definition.id}${suffix}`) {
      throw new Error(`Invalid deliverable skill module: ${name}`);
    }
    return definition;
  });
}
