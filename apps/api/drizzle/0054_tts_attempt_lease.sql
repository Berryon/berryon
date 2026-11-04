ALTER TABLE "tts_requests" ADD COLUMN "last_attempt_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
UPDATE "tts_requests" SET "last_attempt_at" = "created_at";--> statement-breakpoint
ALTER TABLE "tts_requests" ADD COLUMN "provider_audio_url" text;