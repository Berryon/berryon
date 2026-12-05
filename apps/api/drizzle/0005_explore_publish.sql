CREATE TABLE "explore_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"work_id" uuid NOT NULL,
	"generation_task_id" uuid NOT NULL,
	"media_id" uuid NOT NULL,
	"media_type" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"title" text,
	"prompt_snapshot" text,
	"request_payload_snapshot" jsonb,
	"provider" text NOT NULL,
	"provider_model" text NOT NULL,
	"result_url_snapshot" text NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"duration" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "explore_works" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"user_id" text NOT NULL,
	"project_id" uuid NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"category" text,
	"tags" text[] DEFAULT ARRAY[]::text[] NOT NULL,
	"cover_asset_id" uuid,
	"is_public" boolean DEFAULT true NOT NULL,
	"prompt_visibility" text DEFAULT 'public' NOT NULL,
	"references_visibility" text DEFAULT 'hidden' NOT NULL,
	"remix_allowed" boolean DEFAULT true NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "explore_works_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "explore_assets" ADD CONSTRAINT "explore_assets_work_id_explore_works_id_fk" FOREIGN KEY ("work_id") REFERENCES "public"."explore_works"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "explore_assets" ADD CONSTRAINT "explore_assets_generation_task_id_generation_tasks_id_fk" FOREIGN KEY ("generation_task_id") REFERENCES "public"."generation_tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "explore_assets" ADD CONSTRAINT "explore_assets_media_id_ai_images_id_fk" FOREIGN KEY ("media_id") REFERENCES "public"."ai_images"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "explore_works" ADD CONSTRAINT "explore_works_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "explore_works" ADD CONSTRAINT "explore_works_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "explore_assets_work_sort_idx" ON "explore_assets" USING btree ("work_id","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "explore_assets_work_media_unique" ON "explore_assets" USING btree ("work_id","media_id");--> statement-breakpoint
CREATE INDEX "explore_works_public_updated_idx" ON "explore_works" USING btree ("is_public","updated_at");--> statement-breakpoint
CREATE INDEX "explore_works_user_idx" ON "explore_works" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "explore_works_project_idx" ON "explore_works" USING btree ("project_id");