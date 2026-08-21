CREATE TABLE "blocked_ips" (
	"ip_address" text PRIMARY KEY NOT NULL,
	"blocked_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
