ALTER TABLE "user" ADD COLUMN "canvas_storage_limit_bytes" bigint;--> statement-breakpoint
ALTER TABLE "user_storage_usage" ADD COLUMN "canvas_upload_bytes" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "user_storage_usage" ADD COLUMN "canvas_upload_count" integer DEFAULT 0 NOT NULL;
