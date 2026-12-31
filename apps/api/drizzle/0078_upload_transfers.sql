CREATE TABLE "upload_transfers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"bytes" integer NOT NULL,
	"kind" text NOT NULL,
	"route" text NOT NULL,
	"outcome" text NOT NULL,
	"duration_ms" integer NOT NULL,
	"relay_failure" text,
	"country" text,
	"prefers_chinese" boolean NOT NULL
);
--> statement-breakpoint
CREATE INDEX "upload_transfers_created_at_idx" ON "upload_transfers" USING btree ("created_at");