CREATE TABLE "project_agent_files" (
	"project_id" uuid NOT NULL,
	"path" text NOT NULL,
	"kind" text NOT NULL,
	"content" jsonb NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"created_by_run_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "project_agent_files_project_id_path_pk" PRIMARY KEY("project_id","path"),
	CONSTRAINT "project_agent_files_kind" CHECK ("project_agent_files"."kind" = 'reference_card')
);
--> statement-breakpoint
ALTER TABLE "project_agent_files" ADD CONSTRAINT "project_agent_files_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;