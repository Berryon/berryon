SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE TABLE "agent_run_reviews" (
	"run_id" uuid PRIMARY KEY NOT NULL,
	"reviewer_user_id" text NOT NULL,
	"result_score" integer NOT NULL,
	"visual_richness_score" integer NOT NULL,
	"process_score" integer NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agent_run_reviews_result_score_check" CHECK ("agent_run_reviews"."result_score" BETWEEN 1 AND 5),
	CONSTRAINT "agent_run_reviews_visual_richness_score_check" CHECK ("agent_run_reviews"."visual_richness_score" BETWEEN 1 AND 5),
	CONSTRAINT "agent_run_reviews_process_score_check" CHECK ("agent_run_reviews"."process_score" BETWEEN 1 AND 5),
	CONSTRAINT "agent_run_reviews_run_id_agent_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."agent_runs"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "agent_run_reviews_reviewer_user_id_user_id_fk" FOREIGN KEY ("reviewer_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
ALTER TABLE "agent_events" ADD COLUMN "sequence" bigint;
--> statement-breakpoint
CREATE SEQUENCE "agent_events_sequence_seq" AS bigint;
--> statement-breakpoint
WITH "ordered_events" AS (
  SELECT "id", ROW_NUMBER() OVER (ORDER BY "created_at", "id") AS "sequence"
  FROM "agent_events"
)
UPDATE "agent_events"
SET "sequence" = "ordered_events"."sequence"
FROM "ordered_events"
WHERE "agent_events"."id" = "ordered_events"."id";
--> statement-breakpoint
SELECT setval(
  'agent_events_sequence_seq',
  COALESCE(MAX("sequence"), 1),
  MAX("sequence") IS NOT NULL
)
FROM "agent_events";
--> statement-breakpoint
ALTER SEQUENCE "agent_events_sequence_seq" OWNED BY "agent_events"."sequence";
--> statement-breakpoint
ALTER TABLE "agent_events" ALTER COLUMN "sequence" SET DEFAULT nextval('agent_events_sequence_seq');
--> statement-breakpoint
ALTER TABLE "agent_events" ALTER COLUMN "sequence" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "agent_runs" ADD COLUMN "assistant_message_id" uuid;
--> statement-breakpoint
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_user_message_id_agent_messages_id_fk" FOREIGN KEY ("user_message_id") REFERENCES "public"."agent_messages"("id") ON DELETE set null ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "agent_runs" VALIDATE CONSTRAINT "agent_runs_user_message_id_agent_messages_id_fk";
--> statement-breakpoint
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_assistant_message_id_agent_messages_id_fk" FOREIGN KEY ("assistant_message_id") REFERENCES "public"."agent_messages"("id") ON DELETE set null ON UPDATE no action NOT VALID;
--> statement-breakpoint
ALTER TABLE "agent_runs" VALIDATE CONSTRAINT "agent_runs_assistant_message_id_agent_messages_id_fk";
--> statement-breakpoint
CREATE UNIQUE INDEX "agent_events_sequence_unique" ON "agent_events" USING btree ("sequence");
--> statement-breakpoint
CREATE INDEX "agent_runs_created_id_idx" ON "agent_runs" USING btree ("created_at", "id");
--> statement-breakpoint
CREATE INDEX "agent_runs_user_message_id_idx" ON "agent_runs" USING btree ("user_message_id");
--> statement-breakpoint
CREATE INDEX "agent_runs_assistant_message_id_idx" ON "agent_runs" USING btree ("assistant_message_id");
