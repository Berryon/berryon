ALTER TYPE "public"."generation_task_type" ADD VALUE IF NOT EXISTS 'video_edit';--> statement-breakpoint
ALTER TABLE "ai_images" ADD COLUMN IF NOT EXISTS "resolution" text;--> statement-breakpoint
ALTER TABLE "ai_images" ADD COLUMN IF NOT EXISTS "source_video_id" uuid;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "ai_images" ADD CONSTRAINT "ai_images_source_video_id_ai_images_id_fk" FOREIGN KEY ("source_video_id") REFERENCES "public"."ai_images"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
