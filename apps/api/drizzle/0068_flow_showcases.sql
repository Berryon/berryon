CREATE TABLE "flow_showcases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_by" text NOT NULL,
	"copy" jsonb NOT NULL,
	"film_url" text NOT NULL,
	"cover_url" text NOT NULL,
	"runtime_seconds" integer NOT NULL,
	"aspect_ratio" text NOT NULL,
	"visibility" text DEFAULT 'admin' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"node_count" integer NOT NULL,
	"node_type_counts" jsonb NOT NULL,
	"document" jsonb NOT NULL,
	"media_keys" text[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "flow_showcases" ADD CONSTRAINT "flow_showcases_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_flow_showcases_list" ON "flow_showcases" USING btree ("sort_order","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "idx_flow_showcases_media_keys" ON "flow_showcases" USING gin ("media_keys");