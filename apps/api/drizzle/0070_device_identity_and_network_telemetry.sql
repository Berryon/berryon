ALTER TABLE "reward_events" ADD COLUMN "device_hash" text;--> statement-breakpoint
ALTER TABLE "security_events" ADD COLUMN "device_hash" text;--> statement-breakpoint
ALTER TABLE "security_events" ADD COLUMN "country" text;--> statement-breakpoint
ALTER TABLE "security_events" ADD COLUMN "asn" integer;--> statement-breakpoint
ALTER TABLE "security_events" ADD COLUMN "hosting_or_vpn_asn" boolean;--> statement-breakpoint
CREATE INDEX "reward_events_device_type_status_idx" ON "reward_events" USING btree ("device_hash","type","status") WHERE "reward_events"."device_hash" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "security_events_device_created_idx" ON "security_events" USING btree ("device_hash","created_at") WHERE "security_events"."device_hash" IS NOT NULL;