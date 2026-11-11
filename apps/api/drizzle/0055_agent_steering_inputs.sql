CREATE TABLE "agent_run_inputs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"client_submission_id" uuid NOT NULL,
	"sequence" bigserial NOT NULL,
	"status" text DEFAULT 'accepted' NOT NULL,
	"content" jsonb NOT NULL,
	"persisted_content" jsonb NOT NULL,
	"message" text NOT NULL,
	"canvas_context" jsonb NOT NULL,
	"reference_images" jsonb NOT NULL,
	"skill_snapshot" jsonb,
	"generation_overrides" jsonb,
	"moodboard_context" jsonb,
	"user_message_id" uuid,
	"step_index" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"applied_at" timestamp with time zone,
	CONSTRAINT "agent_run_inputs_status_check" CHECK ("agent_run_inputs"."status" IN ('accepted', 'applied'))
);
--> statement-breakpoint
ALTER TABLE "agent_runs" ADD COLUMN "accepts_steering" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_run_inputs" ADD CONSTRAINT "agent_run_inputs_run_id_agent_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."agent_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_run_inputs" ADD CONSTRAINT "agent_run_inputs_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_run_inputs" ADD CONSTRAINT "agent_run_inputs_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_run_inputs" ADD CONSTRAINT "agent_run_inputs_user_message_id_agent_messages_id_fk" FOREIGN KEY ("user_message_id") REFERENCES "public"."agent_messages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "agent_run_inputs_submission_unique" ON "agent_run_inputs" USING btree ("user_id","project_id","client_submission_id");--> statement-breakpoint
CREATE INDEX "agent_run_inputs_run_sequence_idx" ON "agent_run_inputs" USING btree ("run_id","sequence");