CREATE TABLE "flow_share_copies" (
	"user_id" text NOT NULL,
	"token_hash" text NOT NULL,
	"mutation_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	CONSTRAINT "flow_share_copies_user_id_token_hash_mutation_id_pk" PRIMARY KEY("user_id","token_hash","mutation_id")
);
--> statement-breakpoint
CREATE TABLE "flow_share_links" (
	"project_id" uuid PRIMARY KEY NOT NULL,
	"token_hash" text NOT NULL,
	"token" text NOT NULL,
	"allow_copy" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "flow_share_copies" ADD CONSTRAINT "flow_share_copies_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flow_share_copies" ADD CONSTRAINT "flow_share_copies_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flow_share_links" ADD CONSTRAINT "flow_share_links_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;