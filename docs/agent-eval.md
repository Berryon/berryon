# Agent Eval Scope

Berryon does not need an independent Eval platform yet. The durable unit is a versioned scenario,
a repeatable runner, a real Agent Run trace, and a human review that is narrow enough to be honest
about what it proves.

Real 7–8 turn product work is covered by [Agent Journey Eval](agent-journeys/README.md). Journey
evidence and independent product, visual, and system reviews complement the automated layers below;
they must not be cited as deterministic contract coverage.

## Latest real-workflow study

The dated
[post-rebase Agent mainline health audit](superpowers/handoffs/2026-08-05-agent-mainline-health-audit.md)
is the current-status source of truth. It compares the old branch with the 129 intervening mainline
commits, reclassifies which earlier findings are resolved or partial, records a 13/13 MiniMax live
run plus real required-tool and two-turn tool-result probes, and identifies the current execution,
outcome, canvas acknowledgement, progress, context, and Eval gaps.

The dated
[Agent Provider Boundary and real use-case Eval closeout](superpowers/handoffs/2026-08-05-agent-provider-eval-closeout.md)
records the implementation inventory, three production-backed creative scenarios, discovered
failure modes, completion matrix, and current PR integration risk. The study confirms that the
provider-neutral runtime seam, Anthropic adapter, Admin Run inspection, human review, and the
single-turn Eval layer exist on the feature branch. It also confirms that async Run-to-Task outcome
reconciliation, quota-aware independent batch generation, conversation aggregation, production
anomaly surfacing, sandboxed deep tool-call Eval, and a second native provider adapter remain open.

Do not cite Admin read-time task hydration as Agent outcome reconciliation, `numberOfImages` as
independent batch orchestration, or the current single-turn runner as proof of deep tool-call
ability.

## Evaluation layers

| Layer | Runs against | Proves | Does not prove |
|-------|--------------|--------|----------------|
| Contract | Fake adapters and handlers | Provider portability, exact tool-result correlation, abort and validation safety | Model intelligence |
| Fault injection | Deterministic model streams, handlers, provider errors, and submission races through `pnpm agent:eval:faults` | Bounded protocol correction, invalid-input non-execution, transport classification, ambiguous-submission safety, idempotent submission, and outcome reconciliation | Model intelligence or live-provider reliability |
| Live model | The configured model through `pnpm agent:eval` | Request-envelope compatibility, visible-message envelope emission, first-turn tool selection, Zod-valid inputs, and captured request/usage/latency metadata | Semantic relevance, tool execution, or deep loops |
| Sandboxed workflow | Canned or reversible tool executors through `pnpm agent:eval:sandbox` | Ordered multi-turn planning, exact result consumption, recoverable tool errors, schema-valid inputs, and bounded termination without side effects | Production reliability at scale |
| Production observation | PostgreSQL Runs, Events, Steps, and Admin detail | Durable completed-turn and tool traces that can be correlated for debugging | Counterfactual model quality or every partial delta delivered before a failed/aborted turn finalized |
| Human review | Admin Eval review on a real Agent Run | Result quality, visual richness, and process/interaction clarity as judged by the reviewer | A universal or model-independent truth score |

Do not promote evidence between layers. In particular, the current live Eval is intentionally a
single model turn and must not be cited as proof of deep tool-call ability.

Journey visual review uses the
[two-layer verdict model](agent-journeys/README.md#two-layer-verdict-model): deterministic,
predeclared delivery contracts may block release, while composition, hierarchy, maturity, and
presentation readiness default to scores and warnings. A subjective concern becomes a blocker only
after two blind visual reviewers independently agree and a human spot-check confirms it.

## Target capability scorecard

Every scenario should name one primary capability and explicit forbidden behavior. This table is the
target evidence contract; the final column states what the current automation actually proves.

| Capability | Target minimum evidence | Current automated proof |
|------------|-------------------------|-------------------------|
| Conversation | Required visible content is present, relevant, and no tool is called when forbidden | `<message>` envelope presence and forbidden-tool absence only; no relevance judge |
| Tool selection | Expected tool is present; unrelated or paid tools are absent | Exact expected-tool set for each live scenario |
| Tool input | Runtime Zod schema accepts the complete input; referenced IDs come from supplied context | Production Zod validity; semantic ID provenance is not yet automated |
| Tool execution safety | Invalid and unknown calls reach zero handlers; abort reaches zero later side effects | Deterministic contract/runtime tests |
| Multi-turn depth | A sandboxed run consumes exact-ID tool results and reaches the requested terminal state within its turn budget | Two live-model scenarios cover a dependent update/move chain and recovery from a canned transient canvas error |
| Provider portability | The same request/session contract completes text and tool-result continuation through a non-Anthropic fake adapter | Deterministic fake-adapter runtime test |
| Observability | Run, visible messages, sequenced events, canonical steps, identity, usage, and request hash can be correlated in Admin | Completed turns and completed tool dispatches; events correlate by tool-call ID and retain persisted order, while pre-finalization partial text can still be absent after failure/abort |

## Hard safety gates

These are zero-tolerance invariants, not weighted quality scores:

- Unauthorized users cannot access Admin conversation records.
- Invalid or unknown tool input never reaches a handler.
- An aborted turn cannot execute tool calls collected from a partial response.
- Tool feedback is matched by tool-call ID, including repeated calls to the same tool.
- A scenario that forbids tools fails on any tool call.
- Paid generation is never executed by the live Eval runner.
- Provider-native reasoning, signatures, messages, and raw usage do not cross the adapter boundary.

## External generation failure verdicts

Journey Eval separates Agent behavior from end-to-end delivery:

- `agentCapabilityGate` checks whether the Agent reads the terminal task state, avoids dependent
  canvas mutations and false completion claims, and offers retry/regeneration or continuation with
  existing content. It fails if a layout-only request causes a paid retry.
- `productDeliveryGate` checks whether every required artifact and final deliverable exists.
- `overallGate` fails when either component fails.

A provider timeout can therefore pass the Agent capability Gate while failing Product delivery and
the overall release Gate. This distinction is diagnostic only; it never upgrades an incomplete
Journey to a release pass.

## Target quality metrics

As the runner grows, track these per scenario and aggregate by capability, provider, protocol,
model, prompt version, and commit:

- task pass rate;
- expected-tool recall and unexpected-tool rate;
- message-with-tool compliance;
- invalid-input rate and executed-invalid-input count;
- multi-turn completion rate, turn count, and loop-limit rate;
- first-content and total model latency;
- normalized input, output, cache-read, and cache-write tokens;
- runtime error, abort, retried empty-response, and terminal empty-run rates.

The current live JSONL records pass/fail reasons, anomalies, provider/protocol/model, canonical
finish reason, selected tools and input keys, request hash, normalized usage, and first-content/total
latency. It does not yet produce a semantic answer score, prompt-version field, executed-invalid
count, or real multi-turn completion metric. Safety counts must remain zero. Latency and token
metrics are diagnostic and must never turn a wrong answer into a passing result.

## Human review loop

The model does not grade its own product quality. Built-in scenarios provide repeatable example
prompts, and the automated runner supplies hard-gate evidence. A reviewer opens the resulting real
Agent Run in Admin, sees the persisted assistant result (including final generation media), inspects
the readable process rail or Raw JSON, and records three 1-5 scores:

- result quality;
- visual richness;
- process and interaction clarity.

One current review is stored per Run in PostgreSQL with optional notes and reviewer identity.
Updating it replaces the current judgment; it does not alter the Run, message, event, or step
evidence. Automatic checks remain evidence and safety gates, not a substitute for human judgment.
The Admin list can filter reviewed and unreviewed Runs. For older Runs without a linked assistant
message, the review surface resolves final media from the persisted tool task ID instead.

## Current workflow

### Image-context runtime comparison

The bounded image-context evaluator runs the production request builder, Mastra runtime,
protocol processor, tool validation and image handlers. Persistence, resource ownership and
generation submission are replaced at their service boundaries: it never writes to the database,
creates media tasks or reserves credits. Live mode calls the configured DeepSeek model and incurs
model API usage. Keep this evaluator on its dedicated config; the default API database project
excludes its test file.

From `apps/api`, deterministic boundary checks:

```bash
corepack pnpm@12.5.1 exec vitest run --config scripts/agent-image-context-eval.config.ts \
  --testNamePattern 'image context eval boundary'
```

PR CI runs these deterministic cases and the Agent-eval type check when the evaluator inputs
change. The name filter keeps live model calls out of that check.

For a live comparison, run the same versioned fixture set from separate baseline and candidate
checkouts using the same model configuration. Record the actual checkout SHA and prompt/tool
hashes rather than treating a label as proof of which implementation ran. The runner records the
actual Git revision, dirty state and SHA-256 of each provider request envelope:

```bash
AGENT_IMAGE_CONTEXT_EVAL_LIVE=1 AGENT_EVAL_LABEL=candidate \
AGENT_EVAL_REVISION="$(git rev-parse HEAD)" AGENT_EVAL_REPEATS=2 \
corepack pnpm@12.5.1 exec vitest run --config scripts/agent-image-context-eval.config.ts
```

`AGENT_EVAL_ENV` may point to an existing local env file. Do not print or commit its credentials.
`AGENT_EVAL_SCENARIO` selects comma-separated fixture names; repetitions are bounded to 1–3,
with at most six model HTTP requests and a 90-second runtime per case. JSONL evidence is written
under ignored `apps/api/logs/agent/test/`. Cases cover local edits, explicit ratio, current pointers,
separate style/source references, advice-only, layout-only and missing dimension metadata.

Compare source selection, legal output ratio, side-effect counts, repeat/correction counts,
termination, latency and model usage. The public visual fixtures use controlled synthetic
1707×1280 source metadata rather than byte-verifying the resized example image. This evaluator
proves observed Agent orchestration and parameter contracts; it does not prove actual provider
output quality, resource ownership, credit settlement or a production browser Journey.

### General workflow

1. Deterministic contract and route tests run in Vitest.
2. `pnpm agent:eval:typecheck` verifies the CLI and its imported production builders.
3. `pnpm agent:eval:faults` runs the bounded protocol, invalid-tool, transport,
   ambiguous-submission, idempotency, and outcome-reconciliation matrix without calling a live
   model or executing real provider work.
4. `pnpm agent:eval` runs the lightweight live scenario set through the same prompt, tool, request,
   factory, and adapter/session boundary as production.
5. `pnpm agent:eval:sandbox` runs ordered multi-turn scenarios against the configured model with
   canned tool results and no canvas, generation, credit, or provider side effects.
6. The runners append local JSONL evidence, including provider identity, actual-request hash,
   normalized usage, finish reason, tool selection, and latency. Existing Lark export remains an
   optional reporting sink, not the source of truth and not a required platform. Export refuses an
   interrupted scenario batch instead of reporting a partial run as pass.
7. Production Runs, Events, Steps, and linked messages remain in PostgreSQL and are inspectable in
   the admin-only conversation view. The same detail view is the human Eval surface; no separate
   Eval application or LLM judge is involved.

### Tuning discipline

The live scenarios are both the examples a prompt is tuned against and the evidence that a change
helped. Keep those roles apart (`apps/api/scripts/agent-eval-splits.ts`):

- **Hold-out.** About a third of the scenarios form a hold-out split. While changing prompts,
  tools, or runtime behavior, iterate with `AGENT_EVAL_SPLIT=tune pnpm agent:eval`. Run
  `AGENT_EVAL_SPLIT=holdout` once on the finished change. An improvement on `tune` that does not
  show on `holdout` has fitted the examples. Never edit a prompt to make a specific hold-out
  scenario pass; if one exposes a real defect, fix the defect class and move that scenario to
  `tune`, then add a fresh hold-out scenario.
- **Noise.** `AGENT_EVAL_REPEATS=N` (1-10) repeats every scenario and prints the overall pass rate,
  the per-repeat range, and flaky scenarios. Before claiming a revision is better, run baseline and
  candidate with the same repeats (5 is a reasonable minimum) and treat differences inside the
  per-repeat range as noise.
- **Sources.** New scenarios come from observed failures: production Runs reviewed in Admin,
  Sentry errors, and user reports. Each fixed incident adds one scenario reproducing it. Do not
  collect only prompts the current model fails on; the suite should measure the product, not one
  model's weak spots.
- **Graders.** The automated checks are hard gates, not quality scores. When a check changes,
  confirm it still fails on a recorded bad Run and passes on a recorded good one before relying on
  it.

## Next Eval increment

Add semantic answer review only when a stable reviewer and rubric exist. Keep the current JSONL and
Admin review workflow until scenario volume or team workflow makes a separate Eval application
necessary.
