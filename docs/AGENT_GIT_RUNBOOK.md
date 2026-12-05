# Agent Git Runbook

Hard rules for agents and humans working in this repository. They exist because a stale worktree
commit once silently reverted merged work: `51b3daee8` had the latest `main` as its **parent**, but
its **tree** came from an older checkout, so it deleted `apps/web/src/components/ui/marketing-select.tsx`
and its guard test while "merging" an unrelated feature. Git shows that as deletions; nothing in the
merge itself looked wrong.

## Start from a clean base

```bash
git fetch origin
git worktree add ../berryon-<task> -b <branch> origin/main
cd ../berryon-<task>
git rev-parse HEAD            # must equal origin/main
```

- Never reuse an old worktree for a new task; recreate it from `origin/main`.
- Remove the worktree and branch after the PR merges.
- Do not edit `main` directly. `main` requires a PR, passing `quality-gate` and `visual-evidence` checks, and an up-to-date branch.

## Before every commit or push

```bash
git fetch origin
# update your branch onto the current main (rebase or merge; never reset to it)
git rebase origin/main          # or: git merge origin/main
git diff --name-status origin/main...HEAD
git status --short
```

Review the diff scope:

- `M`/`A` files must match the task you were given.
- Any `D` file you did not intend to delete is a **hard stop**. Do not commit, do not push. Drop the
  commit, reset the branch to `origin/main`, and reapply only your intended changes.
- Rerun the scoped checks before pushing (`pnpm check:pr`).

## Prohibited commands (unless the user explicitly asks)

| Command | Why it is dangerous |
| --- | --- |
| `git reset --soft origin/main` / `git reset --hard origin/main` | builds a commit from the current (possibly stale) tree on top of new main; this is how stale trees get grafted |
| `git commit-tree`, `git update-ref`, `git replace`, `git rebase --onto` with a hand-picked tree | reparents history without changing content |
| `git push --force*` to a shared branch | overwrites remote history |
| `git checkout -- .`, `git restore .`, `git clean -fd`, `git stash drop` | discards uncommitted work |
| `git rebase -X ours` / `-X theirs` for a whole branch | accepts one side wholesale and can drop files |
| `git rebase --skip` | silently drops a commit |

If a branch has to be rebuilt, recreate it from `origin/main` and reapply your diff with `git diff`
+ `git apply`, review the result, and re-run checks.

## Conflict policy

1. Resolve conflicts file by file; read both versions before choosing.
2. Never delete a file to "resolve" a conflict. Deletion is a product/feature decision, not a merge
   strategy.
3. When unsure which side is correct, stop and ask the user. A blocked task is cheaper than a
   silent revert.
4. After resolving, rerun the diff-scope review above.

## Guards

- The **pre-push hook** blocks branches behind `origin/main` and warns about deleted files.
- The required **visual-evidence** workflow runs the deletion guard, including for docs-only PRs.
  Intentional deletions require the `allow-deletions` PR label. Adding or removing a label
  refreshes this check on the same commit. It reads current labels from GitHub and falls back to
  the event payload if the API is unavailable. Run `pnpm check:deletions` for a local check.
- The **main ruleset** requires linear history and permits rebase merges. It blocks force pushes
  and branch deletion. Agents must never use a ruleset bypass.
- **Select/UI primitive guard**: `pnpm check:ui-primitives` plus
  `apps/web/src/components/ui/public-select-usage.test.ts`; see `docs/UI_COMPONENT_GUIDELINES.md`.

## When a guard blocks you

1. Read the listed files: they exist on `origin/main` but would disappear from your branch.
2. Check whether your branch base is stale (`git merge-base origin/main HEAD` vs `git log --oneline`).
3. Rebuild the branch from `origin/main` and reapply your intended changes; do not delete the files
   and do not bypass with `--no-verify`.
4. If the deletion is genuinely intended (removing a feature/file), make it explicit: add the
   `allow-deletions` label to the PR and explain why in the PR.
