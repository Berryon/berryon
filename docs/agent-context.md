# Agent Context Health

This document records how Berryon keeps agent context useful without loading unnecessary detail into
every session.

Source inspiration: Anthropic, "How Claude Code works in large codebases: Best practices and where
to start", published May 14, 2026.

## Historical Diagnosis (before subtree guides)

- The repository already had a useful root `AGENTS.md`, and `CLAUDE.md` delegates to it.
- The root guide had grown to include backend commands, frontend design rules, database workflow,
  environment templates, and detailed UI direction in one always-loaded file.
- There were no local `AGENTS.md` files for the major app and package subtrees.
- The repo has many durable docs, but root context duplicated some detail instead of pointing to
  the right document.
- `.claude/commands/agent-test.md` and `.agents/skills/source-command-agent-test/SKILL.md` keep the
  lightweight command workflow on demand.
- `.agents/skills/agent-journey-eval/SKILL.md` keeps realistic multi-turn browser evaluation and
  independent review on demand.

## Current Hierarchy

- Root `AGENTS.md`: project map, cross-cutting invariants, critical gotchas, and pointers.
- Local `AGENTS.md`: package-specific commands, conventions, and verification rules. Each has a
  sibling one-line `CLAUDE.md` (`@AGENTS.md`) because Claude Code auto-loads nested `CLAUDE.md`
  files, not `AGENTS.md`. `apps/web/marketing/AGENTS.md` covers public pages and is also imported
  from `apps/web/src/components/public/CLAUDE.md`.
- `docs/*`: product, architecture, operations, and feature depth.
- Skills and commands: reusable task workflows that should not load in every session.

## Maintenance Rules

- Keep root `AGENTS.md` under roughly 100 lines. A rule belongs there only if it applies across
  subtrees and an agent would plausibly get it wrong without it; state each rule once, in the
  narrowest guide that covers every place it applies.
- Prefer enforcement (lint, scripts, tests) over prose; once a rule is enforced, shorten or drop it.
- Keep "why" and history in `docs`; guides carry actionable instructions.
- Add or update a local `AGENTS.md` (with its `CLAUDE.md`) when a subtree has commands or conventions that differ from
  the repo default.
- Move detailed product, design, and operational writeups into `docs`, then link them from agent
  guides.
- Prefer deterministic scripts for linting, formatting, generated-file checks, i18n checks, CDN
  image checks, and shape meta checks.
- Verify referenced files, executable script names, and helper exports when changing guides.
- Each quarter, archive docs under `plans`, `superpowers`, `brainstorms`, and similar folders that
  are done, superseded, or untouched for 90+ days and unreferenced by live guides, runbooks, or
  code (first pass: 2026-11-25, 165 files). Stale docs are the main way outdated rules reach
  agents through search; see `docs/archive/README.md`.
- Review context every 3 to 6 months, after major model/tooling changes, or when agents repeatedly
  make the same avoidable mistake.

## Adding And Removing Rules

Rules are written for every coding agent, not one tool: they live in `AGENTS.md` files, repository
scripts, git hooks, and CI. Tool-specific files (`CLAUDE.md`, `.claude/skills` links) only point at
those shared sources; shared skills live in `.agents/skills/`.

- **Promotion threshold.** Add a rule only after the same mistake appears in at least two PRs or
  sessions and the mistake is visible in a diff, screenshot, or failing check. Record both
  occurrences (PR numbers or commits) in the commit message that adds the rule. One-off mistakes
  are fixed in code, not in guides.
- **Pick the strongest form.** Prefer, in order: a CI check or hook that fails, a repository script
  agents run, then prose. Prose rules are the fallback for judgment calls.
- **Observe before enforcing.** A new blocking check first runs as a warning (or is tried on recent
  PRs) to confirm it does not misfire on legitimate changes.
- **Remove by experiment.** Each quarterly review, pick the rules that cost the most context or
  look obsolete. Run the same recent real task with and without the rule; if the result does not
  get worse, delete it.
- **Stop loops.** When the same check still fails after three distinct fix attempts, an agent
  stops and reports evidence rather than trying more variations (root `AGENTS.md`).

## Future Improvements

- Add Claude Code permission deny settings for generated/build artifacts if the team standardizes
  on Claude Code settings in this repository.
- Consider code-intelligence/LSP plugin setup for TypeScript symbol navigation if agents struggle
  with text-search ambiguity.
- Add a stop-session review hook only if the team wants automated proposals for context updates.
- Assign a DRI for agent context ownership so useful project knowledge does not remain tribal.
