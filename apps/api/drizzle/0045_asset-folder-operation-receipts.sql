CREATE TABLE "asset_folder_copy_receipts" (
	"copy_id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"source_folder_id" uuid NOT NULL,
	"parent_id" uuid,
	"folder_count" integer NOT NULL,
	"asset_count" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "asset_folder_delete_receipts" (
	"folder_id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"object_keys" jsonb NOT NULL,
	"folder_count" integer NOT NULL,
	"asset_count" integer NOT NULL,
	"cleaned_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "asset_folder_copy_receipts" ADD CONSTRAINT "asset_folder_copy_receipts_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asset_folder_delete_receipts" ADD CONSTRAINT "asset_folder_delete_receipts_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_asset_folder_copy_receipts_user_id" ON "asset_folder_copy_receipts" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_asset_folder_delete_receipts_user_id" ON "asset_folder_delete_receipts" USING btree ("user_id");