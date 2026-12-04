CREATE TABLE "badge_template" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"edition_id" uuid NOT NULL,
	"name" text NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"revision" integer DEFAULT 0 NOT NULL,
	"config" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "badge_template_revision" CHECK ("badge_template"."revision" >= 0),
	CONSTRAINT "badge_template_name" CHECK (char_length("badge_template"."name") between 1 and 100)
);
--> statement-breakpoint
ALTER TABLE "badge_template" ADD CONSTRAINT "badge_template_edition_id_edition_id_fk" FOREIGN KEY ("edition_id") REFERENCES "public"."edition"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "badge_template_edition" ON "badge_template" USING btree ("edition_id");