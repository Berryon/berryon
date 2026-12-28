# Repository workflow

- Use Node 24 and pnpm 12.5.1. Run `corepack enable` and `corepack pnpm@12.5.1 install`. From the repo root, `pnpm dev` copies missing API/Web `.env` examples, starts PostgreSQL and RustFS with Docker when needed, applies migrations, and runs Web, API, and worker. Run `pnpm dev:setup` first if starting apps separately; see `README.md`.
- Start local PostgreSQL with `pnpm docker:up` before database tests. Before PR verification, run `node scripts/ci.mjs plan --base origin/main` to see the affected checks, then `pnpm check:pr` to run them locally. The planner includes untracked files; documentation-only changes skip builds and tests. CI uses the same planner.
- Typecheck with `pnpm typecheck`, or `pnpm exec turbo run typecheck --filter=@repo/web` for one package and its dependencies. Turbo reuses results across worktrees when inputs are unchanged. Avoid bare `tsc --noEmit`: in `apps/web` it re-checks the whole API source and peaks near 5 GB.
- Run `pnpm check:invariants` for code changes. The checker enforces package boundaries and requires a focused, same-stem test beside newly added logic files in its covered paths; see `scripts/check-repo-invariants.ts` for the exact scope and exceptions.
- For JS, TS, and CSS comment changes, run `pnpm check:comments origin/main`. The checker rejects increases in comment count or lines, requires an issue link on TODOs, and requires a reason on suppression annotations; it also runs in the pre-commit hook and PR checks.
- For Web interaction changes, follow `apps/web/AGENTS.md` and `docs/UI_COMPONENT_GUIDELINES.md`.
