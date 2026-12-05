UPDATE "generation_tasks"
SET
  "status" = 'cancelled',
  "error_code" = 'LEGACY_AGENT_CONFIRMATION_REMOVED',
  "error_message" = 'This task was not generated because the legacy confirmation step was removed.',
  "finished_at" = NOW(),
  "updated_at" = NOW(),
  "state_version" = "state_version" + 1
WHERE
  "source" = 'agent'
  AND "status"::text = 'awaiting_submission';
