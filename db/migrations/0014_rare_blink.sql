CREATE TABLE "username_claim" (
	"username" text PRIMARY KEY NOT NULL,
	"user_id" text,
	"claimed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "username_claim_format" CHECK ("username_claim"."username" ~ '^[a-z0-9][a-z0-9_]{1,22}[a-z0-9]$')
);
--> statement-breakpoint
ALTER TABLE "profile" ADD COLUMN "username" text;--> statement-breakpoint
ALTER TABLE "profile" ADD COLUMN "bio" text;--> statement-breakpoint
ALTER TABLE "profile" ADD COLUMN "discoverable" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "username_claim" ADD CONSTRAINT "username_claim_user_id_app_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "username_claim_user" ON "username_claim" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "profile" ADD CONSTRAINT "profile_username_unique" UNIQUE("username");--> statement-breakpoint
ALTER TABLE "profile" ADD CONSTRAINT "profile_username_format" CHECK ("profile"."username" is null or "profile"."username" ~ '^[a-z0-9][a-z0-9_]{1,22}[a-z0-9]$');--> statement-breakpoint
ALTER TABLE "profile" ADD CONSTRAINT "profile_bio_length" CHECK ("profile"."bio" is null or char_length("profile"."bio") <= 280);