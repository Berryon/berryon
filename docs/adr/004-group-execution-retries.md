# 004 Retry a confirmed node group without repeating successful work

Recorded from the existing implementation.

A group can include independent branches and paid generation steps. Replaying every
step after a partial failure could charge twice for completed work. Stopping every
branch at the first failure would also discard independent progress.

The planner supplies the confirmed steps and their dependencies. The runner skips
completed steps before acquiring a concurrency slot and revalidates after waiting.
A failed dependency blocks its descendants. Independent branches can continue
under the shared concurrency limit unless the run is paused or cancelled.

The first failure identifies a retry target for the UI. A retry can include multiple
failed steps. A submission with unknown status might already have been accepted,
so recovery requires an explicit retry for that node. An attempt that stays idle
returns `notStarted` instead of waiting for an active task to finish.

The planner, runner and regression tests live in
`apps/web/src/lib/node-flow-group-execution.ts`,
`apps/web/src/lib/node-flow-group-execution-runner.ts` and
`apps/web/src/lib/node-flow-group-execution-runner.test.ts`.
