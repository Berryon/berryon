ALTER TABLE "explore_assets" DROP CONSTRAINT "explore_assets_generation_task_id_generation_tasks_id_fk";
--> statement-breakpoint
ALTER TABLE "explore_assets" DROP CONSTRAINT "explore_assets_media_id_ai_images_id_fk";
--> statement-breakpoint
ALTER TABLE "explore_works" DROP CONSTRAINT "explore_works_project_id_projects_id_fk";
--> statement-breakpoint
ALTER TABLE "explore_assets" ALTER COLUMN "media_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "explore_works" ALTER COLUMN "project_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "explore_assets" ADD COLUMN "r2_key" text;--> statement-breakpoint
UPDATE "explore_assets"
SET "r2_key" = CASE
  WHEN "result_url_snapshot" ~ '^https?://[^/]+/.+' THEN regexp_replace("result_url_snapshot", '^https?://[^/]+/', '')
  ELSE "result_url_snapshot"
END;--> statement-breakpoint
ALTER TABLE "explore_assets" ALTER COLUMN "r2_key" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "explore_assets" ADD CONSTRAINT "explore_assets_generation_task_id_generation_tasks_id_fk" FOREIGN KEY ("generation_task_id") REFERENCES "public"."generation_tasks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "explore_assets" ADD CONSTRAINT "explore_assets_media_id_ai_images_id_fk" FOREIGN KEY ("media_id") REFERENCES "public"."ai_images"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "explore_works" ADD CONSTRAINT "explore_works_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE set null ON UPDATE no action;
