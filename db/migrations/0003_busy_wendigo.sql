CREATE TABLE "cms_import" (
	"key" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cms_resource" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"edition_id" uuid NOT NULL,
	"tournament_id" uuid,
	"kind" text NOT NULL,
	"key" text NOT NULL,
	"draft" jsonb NOT NULL,
	"published" jsonb,
	"state" text DEFAULT 'draft' NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"published_revision" integer,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"review" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"aliases" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"deleted_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cms_resource_key" UNIQUE("edition_id","kind","key"),
	CONSTRAINT "cms_state" CHECK ("cms_resource"."state" in ('draft','published','archived'))
);
--> statement-breakpoint
CREATE TABLE "cms_route" (
	"kind" text NOT NULL,
	"scope_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"resource_id" uuid NOT NULL,
	CONSTRAINT "cms_route_kind_scope_id_slug_pk" PRIMARY KEY("kind","scope_id","slug")
);
--> statement-breakpoint
CREATE TABLE "form_version" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tournament_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"state" text DEFAULT 'draft' NOT NULL,
	"definition" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "form_version_number" UNIQUE("tournament_id","version"),
	CONSTRAINT "form_state" CHECK ("form_version"."state" in ('draft','published'))
);
--> statement-breakpoint
CREATE TABLE "media_asset" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"edition_id" uuid NOT NULL,
	"tournament_id" uuid,
	"storage_key" text NOT NULL,
	"thumbnail_key" text,
	"mime" text NOT NULL,
	"size" integer NOT NULL,
	"width" integer,
	"height" integer,
	"alt" jsonb NOT NULL,
	"category" text NOT NULL,
	"public" boolean DEFAULT false NOT NULL,
	"approved" boolean DEFAULT false NOT NULL,
	"rights_reference" text,
	"proof_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_asset_storage_key_unique" UNIQUE("storage_key")
);
--> statement-breakpoint
CREATE TABLE "media_reference" (
	"resource_id" uuid NOT NULL,
	"media_id" uuid NOT NULL,
	CONSTRAINT "media_reference_resource_id_media_id_pk" PRIMARY KEY("resource_id","media_id")
);
--> statement-breakpoint
CREATE TABLE "site_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"featured_edition_id" uuid,
	"mail_edition_id" uuid,
	CONSTRAINT "site_singleton" CHECK ("site_settings"."id"=1)
);
--> statement-breakpoint
ALTER TABLE "cms_resource" ADD CONSTRAINT "cms_resource_edition_id_edition_id_fk" FOREIGN KEY ("edition_id") REFERENCES "public"."edition"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms_resource" ADD CONSTRAINT "cms_resource_tournament_id_tournament_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournament"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms_resource" ADD CONSTRAINT "cms_resource_edition_id_tournament_id_tournament_edition_id_id_fk" FOREIGN KEY ("edition_id","tournament_id") REFERENCES "public"."tournament"("edition_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms_route" ADD CONSTRAINT "cms_route_resource_id_cms_resource_id_fk" FOREIGN KEY ("resource_id") REFERENCES "public"."cms_resource"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "form_version" ADD CONSTRAINT "form_version_tournament_id_tournament_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournament"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_asset" ADD CONSTRAINT "media_asset_edition_id_edition_id_fk" FOREIGN KEY ("edition_id") REFERENCES "public"."edition"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_asset" ADD CONSTRAINT "media_asset_tournament_id_tournament_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournament"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_asset" ADD CONSTRAINT "media_asset_edition_id_tournament_id_tournament_edition_id_id_fk" FOREIGN KEY ("edition_id","tournament_id") REFERENCES "public"."tournament"("edition_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_reference" ADD CONSTRAINT "media_reference_resource_id_cms_resource_id_fk" FOREIGN KEY ("resource_id") REFERENCES "public"."cms_resource"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_reference" ADD CONSTRAINT "media_reference_media_id_media_asset_id_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media_asset"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_settings" ADD CONSTRAINT "site_settings_featured_edition_id_edition_id_fk" FOREIGN KEY ("featured_edition_id") REFERENCES "public"."edition"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_settings" ADD CONSTRAINT "site_settings_mail_edition_id_edition_id_fk" FOREIGN KEY ("mail_edition_id") REFERENCES "public"."edition"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cms_publication" ON "cms_resource" USING btree ("edition_id","kind","state");--> statement-breakpoint
CREATE INDEX "media_edition" ON "media_asset" USING btree ("edition_id");