# 002 Recover Agent settlement independently of conversation delivery

Recorded from the existing implementation.

A terminal run may finish while a billing write fails or before auxiliary usage arrives.
Retrying the conversation can repeat model calls and user-visible work.

The conversation path records a settlement failure and returns control. The periodic
sweep in `apps/api/src/index.ts` retries pending terminal runs after a grace period
and picks up unsettled late usage for charged runs. Row locking and billing state
guard the initial charge. A late usage entry is separate from that initial charge.
Self-host does not run the billing sweep.

The ledger can lag the conversation. Monitor pending settlements, and preserve the
retry and late-usage cases in `apps/api/src/lib/__tests__/agent-run-billing.test.ts`
when changing `apps/api/src/lib/agent-run-billing.ts`.

## Project memory

A memory update is billable only when the model returns one valid tool call, the
new revision wins the conditional write, and the conversation completes. Mastra
checks the persisted run status before starting background work. Concurrent
background turns in one process skip a busy project. Across processes, the
revision check decides which call is eligible.

The legacy adapter can prepare memory before the run exists. Settlement closes
memory rows on other terminal statuses at zero cost, including late arrivals.
This exception leaves the pricing of other steps and auxiliary calls unchanged.
An invalid result keeps the cursor in place for the next eligible turn.
