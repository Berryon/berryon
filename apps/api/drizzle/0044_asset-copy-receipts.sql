CREATE TABLE "asset_copy_receipts" (
	"copy_id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"source_asset_id" uuid NOT NULL,
	"folder_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "asset_copy_receipts" ADD CONSTRAINT "asset_copy_receipts_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_asset_copy_receipts_user_id" ON "asset_copy_receipts" USING btree ("user_id");