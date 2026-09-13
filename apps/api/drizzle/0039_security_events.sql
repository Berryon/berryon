CREATE TABLE "security_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"event" text NOT NULL,
	"request_id" text,
	"user_id" text,
	"actor_user_id" text,
	"session_hash" text,
	"task_id" uuid,
	"path" text,
	"ip" text,
	"ip_hash" text,
	"ip_trusted" boolean DEFAULT false NOT NULL,
	"user_agent" text,
	"source" text,
	"model" text,
	"outcome" text NOT NULL,
	"reason" text,
	"policy_version" text,
	"verification" text,
	"clearance_expires_at" timestamp with time zone,
	"http_status" integer
);
--> statement-breakpoint
CREATE INDEX "security_events_created_idx" ON "security_events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "security_events_user_created_idx" ON "security_events" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "security_events_ip_hash_created_idx" ON "security_events" USING btree ("ip_hash","created_at");--> statement-breakpoint
CREATE INDEX "security_events_session_created_idx" ON "security_events" USING btree ("session_hash","created_at");--> statement-breakpoint
CREATE INDEX "security_events_task_idx" ON "security_events" USING btree ("task_id");--> statement-breakpoint
CREATE INDEX "security_events_request_idx" ON "security_events" USING btree ("request_id");--> statement-breakpoint
CREATE INDEX "generation_tasks_user_created_idx" ON "generation_tasks" USING btree ("user_id","created_at");