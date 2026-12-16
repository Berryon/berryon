---
name: delete-comment
description: Audit or clean Berryon code comments when requested. Use for a comment inventory, selective removal, or moving design decisions into ADRs. Avoid triggering on ordinary feature work or review comments.
---

Honor the requested scope. For an audit, leave the checkout unchanged and deliver the inventory and any requested patches separately. Do not publish issues or PRs without authorization.

- Record the base SHA and inspect tracked source with the parser for its language. Use Oxc comment ranges for TS, JS and JSX. Group adjacent standalone line comments when they explain one thing. Keep separate totals for tokens, comment-only lines and inline comments.
- Exclude generated and vendor files from edits. Preserve migrations, statement breakpoints, licenses, type annotations, suppressions, CDN and shape-meta exceptions, public contracts and operational instructions. A string in a prompt, test fixture, URL or regex is data.
- Verify repetition against nearby code. Verify stale claims against the current registry, config, scripts and tests. Remove only the redundant or contradicted portion. Preserve local constraints and unresolved evidence.
- For a workaround, record the observable risk, trigger and regression test in an issue draft. Keep the warning until tracked. A temporary preview URL or an intentional fallback alone is insufficient evidence.
- Move a durable cross-module decision to docs/adr with the trade-off, implementation and test paths. Retain information that a caller needs at the declaration.
- For approved changes, check the patch against the base, compare executable output including JSX whitespace, and run focused tests and pnpm check:comments with the base commit as argument. Report actual source line delta separately from docs and tooling. Never trade unrelated deletions for permission to add comments.

The JS, TS, JSX, TSX and CSS ratchet limits ordinary comment count and lines per file. New files start at zero. New or changed explanations also need valid repository paths, issue references for TODO/FIXME/HACK and reasons for suppressions. Decorative separators fail. Long blocks and repeated declaration names prompt review.

Use `pnpm check:comments --staged` for the index against HEAD, `pnpm lint` for the working tree against the branch point with origin/main (HEAD fallback), and `pnpm check:pr --slice static --base <sha>` to reproduce the PR check. Review deleted files and renamed paths separately for references in untouched files.
