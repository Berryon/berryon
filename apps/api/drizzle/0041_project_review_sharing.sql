CREATE TABLE "project_review_comments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"thread_id" uuid NOT NULL,
	"author_id" text NOT NULL,
	"client_mutation_id" uuid NOT NULL,
	"body" text NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project_review_invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"email" text NOT NULL,
	"token_hash" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"accepted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "project_review_invitations_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "project_review_links" (
	"project_id" uuid PRIMARY KEY NOT NULL,
	"token_hash" text NOT NULL,
	"token" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project_review_members" (
	"project_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "project_review_members_project_id_user_id_pk" PRIMARY KEY("project_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "project_review_presence" (
	"project_id" uuid NOT NULL,
	"connection_id" uuid NOT NULL,
	"user_id" text,
	"camera" jsonb,
	"link_hash" text,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "project_review_presence_project_id_connection_id_pk" PRIMARY KEY("project_id","connection_id")
);
--> statement-breakpoint
CREATE TABLE "project_review_threads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"author_id" text NOT NULL,
	"anchor" jsonb NOT NULL,
	"resolved" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "review_revision" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "project_review_comments" ADD CONSTRAINT "project_review_comments_thread_id_project_review_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."project_review_threads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_review_comments" ADD CONSTRAINT "project_review_comments_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_review_invitations" ADD CONSTRAINT "project_review_invitations_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_review_links" ADD CONSTRAINT "project_review_links_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_review_members" ADD CONSTRAINT "project_review_members_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_review_members" ADD CONSTRAINT "project_review_members_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_review_presence" ADD CONSTRAINT "project_review_presence_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_review_presence" ADD CONSTRAINT "project_review_presence_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_review_threads" ADD CONSTRAINT "project_review_threads_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_review_threads" ADD CONSTRAINT "project_review_threads_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "project_review_comments_mutation_idx" ON "project_review_comments" USING btree ("author_id","client_mutation_id");--> statement-breakpoint
CREATE INDEX "project_review_comments_thread_idx" ON "project_review_comments" USING btree ("thread_id");--> statement-breakpoint
CREATE UNIQUE INDEX "project_review_invitation_email_idx" ON "project_review_invitations" USING btree ("project_id","email");--> statement-breakpoint
CREATE INDEX "project_review_invitation_lookup_idx" ON "project_review_invitations" USING btree ("email");--> statement-breakpoint
CREATE INDEX "project_review_members_user_idx" ON "project_review_members" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "project_review_presence_expiry_idx" ON "project_review_presence" USING btree ("project_id","expires_at");--> statement-breakpoint
CREATE INDEX "project_review_threads_project_idx" ON "project_review_threads" USING btree ("project_id");