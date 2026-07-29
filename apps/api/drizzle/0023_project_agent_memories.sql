CREATE TABLE "project_agent_memories" (
	"project_id" uuid PRIMARY KEY NOT NULL,
	"content" jsonb NOT NULL,
	"updated_through_message_id" uuid,
	"revision" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "project_agent_memories" ADD CONSTRAINT "project_agent_memories_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_agent_memories" ADD CONSTRAINT "project_agent_memories_message_fk" FOREIGN KEY ("updated_through_message_id") REFERENCES "public"."agent_messages"("id") ON DELETE set null ON UPDATE no action;