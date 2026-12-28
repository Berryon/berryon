CREATE TABLE "flow_run_steps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"node_id" text NOT NULL,
	"ordinal" integer NOT NULL,
	"dependencies" text[] NOT NULL,
	"approved_micro_usd" bigint NOT NULL,
	"submission_key" uuid DEFAULT gen_random_uuid() NOT NULL,
	"phase" text NOT NULL,
	"submission" jsonb,
	"receipt" jsonb,
	"attached" boolean DEFAULT false NOT NULL,
	"failures" integer DEFAULT 0 NOT NULL,
	"error_code" text,
	CONSTRAINT "flow_steps_cap" CHECK ("flow_run_steps"."approved_micro_usd" >= 0)
);
--> statement-breakpoint
CREATE TABLE "flow_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"group_id" text NOT NULL,
	"approval_id" uuid NOT NULL,
	"command_hash" text NOT NULL,
	"sequence" bigserial NOT NULL,
	"snapshot" jsonb,
	"approved_micro_usd" bigint NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"reason" text,
	"version" integer DEFAULT 0 NOT NULL,
	"due_at" timestamp with time zone DEFAULT now(),
	"lease" uuid,
	"lease_until" timestamp with time zone,
	"projected_revision" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	CONSTRAINT "flow_runs_total" CHECK ("flow_runs"."approved_micro_usd" >= 0)
);
--> statement-breakpoint
ALTER TABLE "flow_run_steps" ADD CONSTRAINT "flow_run_steps_run_id_flow_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."flow_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flow_runs" ADD CONSTRAINT "flow_runs_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flow_runs" ADD CONSTRAINT "flow_runs_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "flow_steps_node" ON "flow_run_steps" USING btree ("run_id","node_id");--> statement-breakpoint
CREATE UNIQUE INDEX "flow_steps_key" ON "flow_run_steps" USING btree ("submission_key");--> statement-breakpoint
CREATE UNIQUE INDEX "flow_runs_approval" ON "flow_runs" USING btree ("user_id","project_id","approval_id");--> statement-breakpoint
CREATE UNIQUE INDEX "flow_runs_revision" ON "flow_runs" USING btree ("project_id","projected_revision");--> statement-breakpoint
CREATE INDEX "flow_runs_due" ON "flow_runs" USING btree ("due_at") WHERE "flow_runs"."due_at" is not null;--> statement-breakpoint
CREATE INDEX "flow_runs_project" ON "flow_runs" USING btree ("project_id","sequence");