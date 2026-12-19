# Repository workflow

- Use Node 24 and pnpm 12.5.1. Run `corepack enable` and `corepack pnpm@12.5.1 install`; start local PostgreSQL with `pnpm docker:up` before database tests. See `README.md` for the API, Web, and worker development commands.
- Before PR verification, run `node scripts/ci.mjs plan --base origin/main` to see the affected checks, then `pnpm check:pr` to run them locally. The local planner includes untracked files; documentation-only changes skip builds and tests. CI uses the same planner.
- Run `pnpm check:invariants` for code changes. The checker enforces package boundaries and requires a focused, same-stem test beside newly added logic files in its covered paths; see `scripts/check-repo-invariants.ts` for the exact scope and exceptions.
- For Web interaction changes, follow `apps/web/AGENTS.md` and `docs/UI_COMPONENT_GUIDELINES.md`.
