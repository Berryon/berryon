CREATE TABLE "desktop_run_routes" (
	"run_id" text PRIMARY KEY NOT NULL,
	"ai_source" text NOT NULL,
	"account_id" text
);
--> statement-breakpoint
CREATE TABLE "desktop_task_routes" (
	"task_id" uuid PRIMARY KEY NOT NULL,
	"ai_source" text NOT NULL,
	"account_id" text,
	"cloud_task_id" text,
	"attempt" integer DEFAULT 1 NOT NULL,
	"approved_micro_usd" bigint,
	"submission" jsonb
);
--> statement-breakpoint
ALTER TABLE "desktop_task_routes" ADD CONSTRAINT "desktop_task_routes_task_id_generation_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."generation_tasks"("id") ON DELETE cascade ON UPDATE no action;