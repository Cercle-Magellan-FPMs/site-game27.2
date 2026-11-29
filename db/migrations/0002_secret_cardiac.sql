CREATE TABLE "mail_configuration" (
	"edition_id" uuid PRIMARY KEY NOT NULL,
	"account_email" text NOT NULL,
	"sender_name" text NOT NULL,
	"password_ciphertext" text NOT NULL,
	"updated_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "mail_configuration" ADD CONSTRAINT "mail_configuration_edition_id_edition_id_fk" FOREIGN KEY ("edition_id") REFERENCES "public"."edition"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mail_configuration" ADD CONSTRAINT "mail_configuration_updated_by_app_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;