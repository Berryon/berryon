CREATE TABLE "agent_health_cursor" (
	"id" text PRIMARY KEY NOT NULL,
	"scanned_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "agent_issue_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"issue_id" uuid NOT NULL,
	"run_id" uuid,
	"actor_id" text,
	"action" text NOT NULL,
	"from_status" text,
	"to_status" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "agent_issue_occurrences" (
	"issue_id" uuid NOT NULL,
	"run_id" uuid NOT NULL,
	"verdict" text NOT NULL,
	"source" text NOT NULL,
	"code" text,
	"first_chunk_ms" integer,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agent_issue_occurrences_issue_id_run_id_pk" PRIMARY KEY("issue_id","run_id")
);
--> statement-breakpoint
CREATE TABLE "agent_issues" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"fingerprint" text NOT NULL,
	"signal" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"pr" integer,
	"fix_version" text,
	"deployed_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agent_issues_fingerprint_unique" UNIQUE("fingerprint")
);
--> statement-breakpoint
ALTER TABLE "agent_runs" ADD COLUMN "release_version" text;--> statement-breakpoint
ALTER TABLE "agent_issue_history" ADD CONSTRAINT "agent_issue_history_issue_id_agent_issues_id_fk" FOREIGN KEY ("issue_id") REFERENCES "public"."agent_issues"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_issue_history" ADD CONSTRAINT "agent_issue_history_run_id_agent_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."agent_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_issue_occurrences" ADD CONSTRAINT "agent_issue_occurrences_issue_id_agent_issues_id_fk" FOREIGN KEY ("issue_id") REFERENCES "public"."agent_issues"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_issue_occurrences" ADD CONSTRAINT "agent_issue_occurrences_run_id_agent_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."agent_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "agent_issue_occurrences_run_id_idx" ON "agent_issue_occurrences" USING btree ("run_id");
-- agent_runs_updated_idx and generation_tasks_agent_updated_idx are built CONCURRENTLY by db:indexes.
