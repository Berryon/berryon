# Finish approved node canvas runs after the tab closes

Design for local integration `103338fb5`, 27 December 2026. All line references use that tree unless marked otherwise.
Paths beginning with `web/`, `api/` and `runtime/` are relative to `apps/web/src/`, `apps/api/src/` and `apps/generation-runtime/src/` respectively.

**One approval creates one durable run in Postgres.** The shared API advances it. Existing generation tasks execute and settle each paid step.
After the API commits the approval, the browser can disappear before the first task exists. Show “Running on server” only after that commit is confirmed.
Closing a tab, losing the stream or signing out does not stop work. Show Stop and explain the price ceiling and the effect of editing before approval.
Both tabs observe the same run. Write results to the latest project document once, when all admitted work has settled.

## What runs today

- `web/lib/node-flow-group-execution.ts:175-271,313-349,402-435,456-504` orders the group or ad hoc target, follows dependencies through context nodes, skips usable existing media unless regenerating, and prices pending images and videos. Unknown submissions block normal start.
- `web/lib/node-flow-group-execution-runner.ts:135-140,184-185,209-310,350-427` schedules up to four tasks, polls live status every two seconds, times out at 15 minutes and blocks failed descendants. Its maps, promises and timer disappear with the page.
- `web/pages/node-flow/use-node-flow-group-execution.ts:103-106,204-290,347-405,425-501` owns the limiter, cancellation, completed source IDs, per-step caps and requotes. It checks the live document again after waits. Only individual submissions survive.
- `web/pages/node-flow/use-node-flow.ts:556-598,638-701,770-778,809-878` saves a frozen attempt before POST, reuses its ID on uncertain outcomes and polls only known task IDs, accelerated by project events.
  `web/lib/node-flow.ts:749-757` restores submitting to queued or unknown. Neither reconstructs pending descendants.
- The Agent emits a client action (`api/routes/agent/flow-tools.ts:185-208`). `web/lib/flow-agent-run.ts:48-95` checks expected revisions and creates a target with regeneration baselines.
  The card instantiates a separate copy of the group hook with its own limiter, automatic budget and report (`web/pages/node-flow/index.tsx:170-182`, `web/pages/node-flow/use-flow-agent-run.ts:21-51,61-99`).

## Approval and ownership

1. Commit the editor draft, run the purchase gate once, await the existing save barrier including title jobs, then recheck the displayed plan against the acknowledged v2 graph.
   Abort on a conflict or changed confirmation. See `web/pages/node-flow/use-node-flow.ts:374-382,604-635` and `web/pages/node-flow/index.tsx:925-940`.
2. Send one authenticated `POST /api/flow-runs` with a stable approval UUID, project ID, saved flow revision, last observed approval sequence, group ID or Agent proposal ID, ordered plan digest, per-node caps, total and result display preference.
   Keep the UUID across clearance retries and uncertain responses. Apply app clearance, body limit and rate gates to this bounded command and every reapproval (`api/index.ts:190-214`, `web/lib/generation-command-headers.ts:24-44`).
   Never persist a browser token. The quoted deliverable precedent checks clearance at acceptance (`api/routes/agent/deliverables/routes.ts:123-133`).
3. Verify ownership, live project, flow editor and capability. On replay look up the approval first, even after the document has advanced.
   Return its run for an identical command, reject changed content under the same key. A lost response triggers lookup or exact replay, never a browser fallback.
4. With fresh tariffs, rebuild the plan from the saved document, including external inputs. Compare the canonical plan, pending set, regeneration baselines, prices and sum.
   Return a fresh preview on mismatch, refuse invalid or cyclic graphs and unresolved legacy attempts. Check available balance for the total. An Agent proposal is never spending authority.
5. In one transaction lock user then project, repeat the replay lookup, verify the read revision and owner again, check overlap and commit run and steps due now. No network calls under locks.
   Reject an overlapping active target and return its run ID. If any overlapping run started since the dialog opened, reject the stale preview even if that run already finished without a document change. Disjoint groups can coexist.

Use two new shared Drizzle tables with reviewed SQL and metadata. Keep `projects.canvas_data` as the editable graph (`api/db/schema.ts:264-286`). Its prunable `runs[]` cannot be a durable queue (`web/lib/node-flow.ts:569-583`).

| Record | Fields and constraints |
| --- | --- |
| `flow_runs` | UUID, user/project FKs, unique (user, project, approval UUID), command digest, increasing approval sequence, origin and target, optional Agent run/tool IDs, parent retry ID, base flow revision, versioned immutable plan JSONB, tariff revision, approved total in bigint micro-USD, state, reason, stop time, next due time, lease UUID/expiry, monotonic version, timestamps, optional projected revision and report ID. Index due active runs and project history. |
| `flow_run_steps` | PK (run, node), stable ordinal and dependencies, baseline fingerprint, approved cap, immutable step UUID, private unique submission key, frozen resolved request when ready, phase, attempts/backoff, observed task version, safe error, output IDs and attachment outcome. Use the step UUID as both predicted task UUID and canvas attempt ID. Skips never get a task. Index the UUID uniquely. |

The predicted UUID exists before task insertion, so it has no immediate task FK. The committed admission transition proves the binding.
`generation_tasks` owns status, reservation, charge, errors and ordered results (`api/db/schema-generation-tasks.ts:75-134,165-168`). Never duplicate a balance or infer success from the canvas.
Keep receipts and output references for the life of the project. Paginate history. Discard bulky snapshots after finalization and the rebase window. Honor project/account deletion and hidden tasks. Keep approval identities for replay.

Runs start active. Stop or required review closes admission and drains existing tasks. Final states are completed, partial, failed, stopped or needs review. A fresh approval creates a new run.
Steps move from waiting to prepared to admitted, then succeeded, partial, failed or cancelled. Skipped, blocked and never started are explicit outcomes. Record the first blocking reason and distinguish user cancellation from review.

## Freeze intent, check edits

Freeze the ordered target, selected work versus skips, graph dependencies, prompts and parts, connected text, media identities and durations, model settings and defaults, output counts, prior attempt/origin, regeneration flags, caps and planner version.
Store just the required graph slice and durable resource keys. Bind pending inputs to producer step IDs. Only the first usable matching result of that exact step feeds a child. Preserve every delivered result for history.
Read live permissions, resource access, moderation, provider availability, BYOK configuration, tariffs, balance, limits, stop state and committed graph compatibility. Keep credentials out of the run.

- Before preparation and again under the project lock inside admission, compare the saved graph needed by remaining steps with the baseline.
  Include ordered incoming edges, sources, drafts, selected media, latest attempts and group membership. Ignore title, geometry, viewport and unrelated work. Compare against the pre-run graph since intermediate outputs live separately.
- A saved downstream prompt change, disconnection, deleted member or replaced input stops further admissions for that run, even at the same price.
  Drain in-flight tasks, preserve results and show **Review remaining steps**. This preserves the protection in `web/pages/node-flow/use-node-flow-group-execution.test.tsx:446-474`.
- The first committed transaction wins. An unsaved edit cannot revoke a task. An undo restoring the baseline before the check is harmless.
  After a stop, undo never restarts spending. A deleted node stays deleted. Project deletion closes admission and requests cancellation, with no project write or chat insert.
- A run owns its pending image and video targets until finalization. Reads of frozen external inputs do not claim those nodes. Show ownership in both tabs.
  Block competing generation on owned targets, including manual and batch attempts. Serialize the flow PATCH check for newly active browser attempts with run creation on the same project lock.
  The browser must save the attempt before POST. Ordinary edits remain possible. An already saved legacy active or unknown attempt takes precedence.

## Shared planning and submission

Move the pure code into `packages/shared/src/node-flow/` with narrow web re-exports. Run the same functions for the interactive preview, authoritative plan and resolved step. Pin the plan format and drain old versions before removing support.

- Extract dependency order, pending projection, eligibility, skip/retry rules and ready-set calculation from the planner and runner above.
  Keep `pending.invalid` strictly inside preview (`web/lib/node-flow-group-execution.ts:507-584`). Use typed producer slots in storage.
- Extract reference ordering, inline mentions, image deduplication, text prefixes and assets (`web/lib/node-flow-references.ts:25-49,101-186`), validation and request construction (`web/lib/node-flow.ts:309-441`), image settings (`web/lib/node-flow-image-settings.ts:58-129`) and video modes, frames, clip limits and seconds (`web/lib/node-flow-video-settings.ts:221-300,374-516`).
- Split pure construction from random IDs, transient full-document capacity simulation and translated errors. Inject billing mode, tariff snapshot and clock in place of Vite globals (`web/lib/node-flow-quote.ts:13-61`).
  Use shared quote functions. Canonicalize object keys and durable media identities, preserve array order. The Agent's revision hash omits edges and media (`web/lib/node-flow-agent-graph.ts:26-28`).
- Keep UI state, drafts, preferences, undo, clearance and dialogs in web. Keep storage, ownership, moderation, provider routing, final quote and reservation in API.
  Factor the existing route validators, dimension/count normalization and context compilation into API functions used by both callers (`api/routes/ai-images/generate.ts:75-160,172-229`, `api/routes/ai-images/video.ts:66-149`).
- Resolve keys through `api/lib/media-storage-normalize.ts:51-65` and `api/lib/generation-task-result-compat.ts:8-29`. Rebuild the approved input with real outputs, validate through the same Zod schemas and access checks.
  Reject inline bytes, missing or inaccessible references and changes beyond declared slots. Persist this exact request before submission. Never re-plan from a live draft on recovery.

## Advancing the graph

Use a bounded API sweep at startup and every few seconds while busy, backing off when idle. Drain on shutdown. This works with no browser and multiple API instances.
The API already hosts recovery timers (`api/index.ts:332-377,420-433`). The closest precedent is `api/routes/agent/deliverables/continuation.ts:43-130,225-247,288-304`.
Reuse its lease and admission pattern. Its Workflow requirement and exact-price slots do not fit these UI tasks (`api/lib/generation-task-service.ts:454-460,559-575`).

1. Claim one due run in a short transaction with `FOR UPDATE SKIP LOCKED`, a random lease token and database expiry. Commit before async work.
   Reclaim expired leases. Fence every later mutation by token, expiry and expected phase. Bound each pass, yield fairly and renew only while making progress.
2. Join admitted steps to their exact task by UUID, owner, project and key. Read committed states, normalize outputs and derive progress in plan order. Missing admitted tasks require investigation.
   Never replace them. Resolve skips only after their dependencies, cascade blocked descendants, then select ready steps. A nonempty graph with no possible progress is an invariant failure.
3. Prepare one ready request per turn. Call `submitGenerationTask` with `getDefaultAIService()`, source `ui` for both entry points, the predicted UUID, private server-generated key, `approvedMicroUsd` and `approvalIsCap: true`.
   Preserve the service's BYOK, media, moderation and tariff checks (`api/lib/generation-task-service.ts:271-302,343-429`).
4. In its existing `beforeReserve(tx)`, after the user lock, lock project then run then step. Recheck access, edit guard, lease, dependencies, stop flag, active allowance, request identity and cap. Change exactly one prepared step to admitted or throw.
   Task insert, debit, optional Workflow outbox and step transition now commit or roll back together (`api/lib/generation-task-service.ts:497-628`).
   Record a definitive rejection after rollback in a separate transaction only if the lease still matches and the step remains unadmitted.
5. Release the lease and set the next due time. Revisit immediately for more ready work, periodically while waiting, with bounded jittered backoff for rate limits, capacity or transient preparation failures.
   If transient preparation errors exhaust their retry budget, stop for review. Time spent waiting for an available slot does not count as a failed attempt.
   Never time out an admitted task based on the browser timer. Alert on overdue tasks and let the execution engine recover them.

The unique task key is scoped to the user. Existing replay compares project, source, type and model without checking the full ordinary request (`api/lib/generation-task-idempotency.ts:35-62`).
Replay can bypass the hook (`api/lib/generation-task-service.ts:325-328,500-515,650-665`).
After any uncertain return, reread the durable binding before classifying the error. A committed admission only reconciles.
An uncommitted one retries the same bytes and key. Reject a different UUID or unbound replay. An expired owner cannot admit after another owner or Stop wins.
This guarantees at most one Berryon task and reservation per approved step, with eventual admission for eligible work while services are healthy.
No database transaction can guarantee one external provider call across a lost HTTP response. Preserve each engine's ambiguous submission handling.

**Completion notifications only reduce latency.** Initially use the sweep alone. Later wake it by task ID from existing Postgres notifications (`api/lib/generation-task-finalization.ts:281-294,496-509`, `runtime/adapters/postgres/settlement.ts:95-120`).
The listener can be unavailable (`api/lib/realtime-bus.ts:116-169`). Duplicate, lost and reordered events can only request another read.

### Existing execution engines

- Cloud dispatch happens after commit (`api/lib/generation-task-service.ts:193-199,663-665`). The Workflow ID is the task UUID, with duplicate lookup (`runtime/dispatch/dispatch.ts:57-80`).
  The minute cron recovers pending outbox and errored workflows (`apps/generation-runtime/wrangler.jsonc:49-50`, `runtime/index.ts:31-38`, `runtime/scheduled.ts:21-48`). A started request without identity waits for evidence (`runtime/workflow/recovery.ts:59-70`).
- Self-host selects `legacy_worker` (`api/lib/generation-execution-engine.ts:27-35`). `apps/worker/src/index.ts:1-11` starts the API worker loop. Claims can be disabled (`api/worker.ts:90-140`).
  Queued and stale work is locked and fenced by attempt count (`api/lib/generation-task-repository.ts:97-185`). Delivery checkpoints protect ambiguous submissions (`api/worker/delivery-checkpoint.ts:335-343`, `api/lib/fal-task-runner.ts:318-373`).
- Require a running API and the selected executor. An outage delays the run until recovery. Local upstream `oss/main@bad467726` contains API, web and worker only. No run-level Cloudflare dependency, second queue or extra daemon.

## Money, failures and Stop

- Validate nonnegative safe whole micro-USD amounts and checked sums. Each pending step gets one immutable cap. Skips cost zero. Require the total to equal their sum.
  With one admission per step and charge ≤ reservation ≤ cap, even concurrent admissions cannot exceed the approved total. Never transfer savings or refunds between nodes.
- Reserve the current server price just in time. A lower price is fine. A higher price, stale tariff, or insufficient balance halts new work and drains admitted tasks.
  Another purchase can exhaust the balance after approval. Self-host reserves zero and shows units of work. Provider charges under BYOK remain possible.
- For review, reprice only remaining work with resolved inputs, using the service's verified reference seconds and `getTaskQuote` (`api/lib/generation-task-service.ts:364-400,539-574`, `api/lib/generation-task-pricing.ts:190-218`).
  Bind the revised quote to those inputs and recheck at approval. Reusing the original estimate can cause an endless confirmation loop.
- The service enforces cross-instance active and rate limits, zero reservation, tariff freshness and 402 (`api/lib/generation-task-service-helpers.ts:474-505,554-585,621-665`).
  Use at most four outstanding flow tasks per user across groups under that user lock. Keep normal service limits authoritative.
- Read actual charges from settled tasks. Legacy settlement handles partial images, consumption and failure refunds (`api/lib/generation-task-finalization.ts:241-262,384,438-471`, `api/lib/balance-service.ts:126-162,193-300`).
  Cloud does likewise (`runtime/adapters/postgres/settlement.ts:251-319,457-465,508-531`). The coordinator never mutates balances.
- A partial image batch with usable output satisfies dependencies. Record requested and delivered counts.
  Zero usable results or a definitive provider or input rejection blocks descendants, while independent branches continue. Report partial for mixed outcomes or short delivery, failed when all attempted work failed.
  Retry requires fresh approval for remaining work with pinned successes and new IDs. Never call generic paid retry as crash recovery (`api/lib/generation-task-retry-service.ts:425-446`).
- A refunded Cloud timeout can later become free success within 24 hours (`runtime/workflow/delivery-policy.ts:14-17,49-63`, `runtime/adapters/postgres/settlement.ts:399-424,462-464`).
  Treat refunded late results as history only, even if first observed after recovery. Show them on fresh reads without reopening the graph, changing the report or authorizing children.
- Stop locks the run, sets a durable stop reason, invalidates preparation and closes admission. After commit, reconcile and retry outstanding cancellation requests through `cancelGenerationTasks`.
  Queued work can refund immediately, running Workflow cancellation may be requested or unavailable, and fresh legacy running work cannot be cancelled (`api/lib/generation-task-cancellation.ts:48-166,203-241`). Show **Stopping** until settled, then **Stopped**, including any success and charge that won the race.

## Document ownership and two tabs

This checkout has `web/pages/node-flow/use-node-flow-save.test.ts:86-164,359-397` but no separate `use-node-flow-save.ts`. Save logic lives in the main hook.
`web/pages/node-flow/use-node-flow.ts:216-291,303-322,400-411,436-449` queues whole snapshots at flow revision + 1, including renames. A 409 triggers readback.
Only matching name and content confirm the save. A real mismatch freezes writes. The cache merges metadata, without merging two graphs (`web/hooks/use-projects.ts:150-158,174-205`).
`api/routes/projects.ts:44-68,500-518,600-687` validates editor, version and embedded project IDs, compares the **JSON flow revision**, stores media keys, increments the separate canvas and review counters and publishes a review event. The canvas delta path excludes flows.

| Approach | Consequence |
| --- | --- |
| Server never writes the document | Store results with runs. On open or poll, overlay them and fold eligible results into the next browser save. Avoids a second writer, but unopened projects, copies and readers of raw documents stay stale. Need durable application or dismissal receipts committed with PATCH to prevent replay after clearing, pruning or undo. Two auto-saving tabs can race. |
| **One server write at run end** | All readers see eligible outputs while the browser is closed. Each run adds at most one document revision. Requires guarded attachment and a narrow rebase for dirty editors. Choose this for offline completeness. |
| Write after every task | Exposes intermediate media everywhere but multiplies whole-document writes and conflicts. Keep intermediate media in the run view instead. |

**Finish transaction.** Follow the user → project → run lock order, recheck lease and terminal steps, and start from the latest stored v2 document. A new edit either preceded this read or must pass a later revision check. Never write the approval snapshot back.

1. Determine eligibility against the unmodified latest graph for all steps before applying any. Match the owner, type, approved inputs including upstream lineage, baseline media, origin, preview and last attempt.
   Skip a changed, missing or superseded target. Do not resurrect nodes, edges or deliberately cleared results. Mark detached steps with a reason and offer **Insert from run history**.
2. In plan order, append each eligible compact terminal attempt exactly once, keyed by step UUID. Keep earlier takes, set the first matching result and origin on success and retain prior media on failure.
   Preserve live drafts, title, layout, resize flags, groups and viewport. No active server jobs enter document polling. Unsubmitted steps appear only in run status.
3. Extract a shared pure result projector from `web/lib/node-flow.ts:505-583,615-719` and `packages/shared/src/schemas/node-flow.ts:386-425`.
   The existing helper requires an active record, clears preview/resize and can allocate random IDs (`web/lib/node-flow.ts:490-495,600-606,621-632,662`).
   Use history first. Derive any optional stack and edge IDs deterministically from step and media. Freeze the placement mode at approval, never read another tab's preferences.
4. Check the candidate including resolved URLs against the schema and existing active-task capacity. Drop optional extras first. If an attachment still fails, leave that result in history and continue.
   Three batches per node and 256 KiB are real limits (`packages/shared/src/schemas/node-flow.ts:223-225,508-530,556-594,690`). A full document must never stall settlement.
5. Reuse the flow PATCH write rules, bump flow revision once only if changed, and record a receipt with revision, baseline guards, ordered compact attachments and projector version. Make (project, projected revision) unique when set.
   Commit document, outcome, receipts and any Agent report together. Publish after commit. A crash rolls back all of these or leaves a finished run that cannot reapply.
   Preserve task-backed results even when nothing attaches. Respect terminal task soft deletion (`api/lib/generation-task-service.ts:812-834`).

**Read and reconcile.** Owner-scoped list/detail and idempotent Stop endpoints expose progress, failure reasons, reserved versus charged amounts, result links and projection revision.
Include the latest approval sequence and current flow revision. Never expose keys used for submission, provider payloads or raw diagnostics.

- Load active and recent runs on open, focus and reconnect. Poll even idle visible tabs slowly to discover another tab's start, faster while active. Invalidate on project events (`api/routes/projects.ts:250-295`). Key by account, project and run.
  Reject stale responses by request sequence and monotonic run version. Increment the version on every persisted transition.
  Use fresh task reads for late deliveries. Legacy status can change without a task version bump (`api/lib/generation-task-finalization.ts:207-239`).
- Render transient node badges and intermediate results separately. Keep Stop reachable from run history even if the group disappears. When the project advances, fetch it uncached.
  Adopt only into a clean editor after rechecking identity, drafts, pending saves and title work. Reset stale undo history on unrelated remote edits. Updating React Query alone will miss the hook's initial state (`web/pages/node-flow/use-node-flow.ts:87-101`).
- For dirty tabs or a 409, serialize through the save queue. First try existing exact acknowledgement. Otherwise fetch and replay only a contiguous chain of recorded result revisions over the confirmed base or uncertain PATCH snapshot.
  Require canonical equality with the fresh remote graph **and name**. Matching the second base proves a lost PATCH committed before a projection. Missing receipts or differing user edits keep the normal conflict UI and local draft intact.
- On proof, set the remote as confirmed base, replay those same attachments onto the latest local draft with the same guards, keep local changes dirty and save at remote + 1. Never retry an uncertain rename blindly.
  If a local edit conflicts with placement, keep the result in history. Never just bump a stale snapshot's revision. Keep projection outside undo and preserve newer takes as in `web/lib/node-flow-history.ts:45-78,120-149`.

## Flow Agent

Today an unsuccessful run or planned follow-up can set a React report. The chat takes it before delivery, with a six-turn limit (`web/pages/node-flow/use-flow-agent-run.ts:26-40`, `web/components/node-flow/use-flow-agent-chat.ts:105-137`).
POSTing it starts a model turn with browser graph acknowledgements and separate usage settlement (`api/routes/agent/flow-chat.ts:118-192`, `api/lib/agent-run-billing.ts:89-90,205`).

- Save the resolved proposal as an Agent event before emitting the action, scoped to owner, project, Agent run and tool call (`api/routes/agent/tool-handler-events.ts:3-18`, `api/db/schema-agent-runtime.ts:306-328`). Include targets, expected revisions, regenerate and follow-up.
  Validate them again at approval. Deduplicate initial approval by proposal across tabs. A retry references the previous run and gets a new confirmation. A tool acknowledgement means awaiting approval until durable start.
- At terminal commit insert one `agent_messages` row with a preallocated UUID unique to this flow run, role `user` and a structured `flow_run` segment.
  Build from approved titles and actual outcomes, including deleted nodes. Map usable and skipped to succeeded, unstarted to not_started and other failures to failed with safe codes.
  Keep cancellation and partial detail on the run.
  The next turn reads the report through normal history (`packages/shared/src/schemas/node-flow-agent.ts:103-120`, `api/routes/agent/message-history.ts:45-91`, `api/routes/agent/prompt-messages.ts:567,581-595`).
- Refresh history in both tabs. Remove browser report POST for server runs. Offer **Continue** with a fresh graph and ordinary chat submission ID, explicitly loading the linked report if outside the history window.
  Treat saved follow-up as a suggestion. Update `api/routes/agent/flow-prompt.ts:36-43` and `api/routes/agent/flow-tools.ts:119-125` which currently promise automatic continuation.
- **No unattended model turn, graph edits or additional generations.** Remaining money does not authorize new nodes. Keep the existing automatic budget local to its foreground session for explicit requests only.
  Debit it once per confirmed approval, hold it on ambiguous start and disable it for follow-ups until explicitly enabled again. Never restore a spending grant from a report.

## Delivery and verification

Implement shared paths in `Berryon/berryon` and sync downstream. The local integration includes Flow Agent files absent from the inspected upstream tip.
Land the adapter after those files exist upstream. Keep Cloud-specific tests and security policy private. No push of this integration commit.

1. **Group runs end to end, large, roughly 5–8 engineering days.** Move the pure functions, add schema and approval/read/Stop API, one outstanding step per run, sweep, guarded terminal projection, rebase and polling behind a group flag. Keep all eligible outputs in history, defer optional stacks.
   This is the smallest independent close-tab release. Risk is request parity and concurrent saves. Use the existing planner properties (`web/lib/node-flow-group-execution.property.test.ts:224-268,298-317`) plus the crash and acceptance tests below.
2. **Agent cards, medium, 2–3 days.** Enable the same coordinator for approved proposals, persist reports, update prompt and Continue behavior.
   Test duplicate approvals, stale revisions, budget races, chat closed before completion, one report after restart and zero automatic model calls. Risk is accidental spend or duplicate history.
3. **Parallelism and display parity, medium, 2–3 days.** Fill up to four slots fairly across runs, restore deterministic stack preference and add completion wakeups only if measured delay warrants them.
   Test diamonds, independent failures, two users, cancellation at capacity, layout limits and lost notifications. Risk is rate pressure and starvation.
4. **Retire the old scheduler, small, 1–2 days.** After supported clients drain, remove browser group dispatch and obsolete switches. Preserve single-node unknown recovery. Test mixed-version upgrades and rollback. Risk is stranding a legacy attempt.

**Release gates for the first applicable PR**

- Property tests generate DAGs, cycles, skipped and regenerated sources, duplicate URLs, text mentions, frames and partial batches.
  Assert preview/request parity, stable order, no child before usable parents, at most one task per step, sum of charges within approval, idempotent projection and unchanged unrelated fields under edits, undo and pruning.
- Run real Postgres tests serially with two API instances and fake providers. Kill after approval, lease, frozen request, inside admission before commit, after commit before dispatch/response, after settlement and either side of projection commit.
  Lose or duplicate every notification. Verify one debit per paid task, zero for self-host, at most one refund per task, task/outbox identity, expired lease fencing, Stop races and convergence after restart.
- Test price increase/decrease, exhausted balance, transient limits, revoked access, late free success, no usable result, stale PATCH, lost rename response, full graph and deletion.
  Exercise both self-host worker and Cloud outbox recovery. Run affected package typechecks and focused tests only.
- Browser acceptance runs an image → image → video chain. Close immediately after the durable response. Verify all tasks, correct input IDs, final stored graph and charges **before reopening**.
  Reopen two tabs, edit one while the other polls, race Stop and retry, and verify convergence without duplicate generation. Repeat from the Agent card and verify one report.

**Rollout.** Install additive migrations first. Deploy readers, save guards and sweep before enabling starts. Compare plans without submitting, then canary groups and Agent separately on both engines. Once a project opts in, require a capable client for new browser attempts.
Let old submitted attempts settle, recover unknown IDs through their original frozen path and request fresh approval for unseen remaining nodes. Never infer a live group or remaining spend from `runs[]`.

**Rollback.** Disable new approvals first. Keep the compatible sweep, Stop, reads and projection until drained.
For a safety incident pause new step admissions inside the transaction, continue reconciling paid tasks and require review before resuming. Never hand accepted runs back to a browser or drop their tables.

**Observe.** Track approval-to-first-task, settlement-to-child delay, oldest overdue run, expired leases, duplicate starts, review reasons, blocked descendants, cancellations, detached outputs, rebase conflicts and missing reports.
Alert on a missing admitted task, cap violation, stalled sweep or duplicate binding. Log run, step, task and engine IDs with safe codes only.

Defer generic workflow infrastructure, per-run escrow, collaborative graph merging and unattended Agent planning. The approved graph, existing task ledger and one recoverable API loop cover this scope.
