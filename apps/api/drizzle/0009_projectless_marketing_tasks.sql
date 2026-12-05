ALTER TABLE "ai_images" ALTER COLUMN "project_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "generation_tasks" ALTER COLUMN "project_id" DROP NOT NULL;