import { existsSync, rmSync } from "node:fs";

const output = ".turbo/typecheck";
if (!existsSync(`${output}/types/apps/api/src/client.d.ts`))
  rmSync(output, { recursive: true, force: true });
