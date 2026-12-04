ALTER TABLE "media_asset" ADD CONSTRAINT "media_edition_id" UNIQUE("edition_id","id");--> statement-breakpoint
CREATE TABLE "food_category" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"edition_id" uuid NOT NULL,
	"draft" jsonb NOT NULL,
	"published" jsonb,
	"revision" integer DEFAULT 0 NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "food_category_scope" UNIQUE("edition_id","id"),
	CONSTRAINT "food_category_revision" CHECK ("food_category"."revision">=0)
);
--> statement-breakpoint
CREATE TABLE "food_configuration" (
	"edition_id" uuid PRIMARY KEY NOT NULL,
	"draft" jsonb NOT NULL,
	"published" jsonb,
	"revision" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "food_configuration_revision" CHECK ("food_configuration"."revision">=0)
);
--> statement-breakpoint
CREATE TABLE "food_media" (
	"media_id" uuid PRIMARY KEY NOT NULL,
	"edition_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "food_product" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"edition_id" uuid NOT NULL,
	"draft" jsonb NOT NULL,
	"published" jsonb,
	"draft_category_id" uuid,
	"published_category_id" uuid,
	"draft_photo_id" uuid,
	"published_photo_id" uuid,
	"stock_total" integer,
	"revision" integer DEFAULT 0 NOT NULL,
	"published_version" integer DEFAULT 0 NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "food_product_scope" UNIQUE("edition_id","id"),
	CONSTRAINT "food_product_revision" CHECK ("food_product"."revision">=0 and "food_product"."published_version">=0),
	CONSTRAINT "food_product_stock" CHECK ("food_product"."stock_total" is null or "food_product"."stock_total">=0),
	CONSTRAINT "food_product_draft_category" CHECK (("food_product"."draft"->>'categoryId') is not distinct from "food_product"."draft_category_id"::text),
	CONSTRAINT "food_product_published_category" CHECK (("food_product"."published"->>'categoryId') is not distinct from "food_product"."published_category_id"::text),
	CONSTRAINT "food_product_draft_photo" CHECK (("food_product"."draft"->>'photoId') is not distinct from "food_product"."draft_photo_id"::text),
	CONSTRAINT "food_product_published_photo" CHECK (("food_product"."published"->>'photoId') is not distinct from "food_product"."published_photo_id"::text)
);
--> statement-breakpoint
CREATE TABLE "food_reservation" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"edition_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"slot_id" uuid NOT NULL,
	"reference" text NOT NULL,
	"state" text DEFAULT 'draft' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"idempotency_key" uuid NOT NULL,
	"request_hash" text NOT NULL,
	"inventory_released" boolean DEFAULT false NOT NULL,
	"capacity_released" boolean DEFAULT false NOT NULL,
	"revision" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"confirmed_at" timestamp with time zone,
	"prepared_at" timestamp with time zone,
	"ready_at" timestamp with time zone,
	"collected_at" timestamp with time zone,
	"collected_by" text,
	"cancelled_at" timestamp with time zone,
	CONSTRAINT "food_reservation_reference_unique" UNIQUE("reference"),
	CONSTRAINT "food_reservation_scope" UNIQUE("edition_id","id"),
	CONSTRAINT "food_reservation_idempotency" UNIQUE("edition_id","user_id","idempotency_key"),
	CONSTRAINT "food_reservation_state" CHECK ("food_reservation"."state" in ('draft','reserved','preparing','ready','collected','cancelled','no-show')),
	CONSTRAINT "food_reservation_reference" CHECK ("food_reservation"."reference" ~ '^R-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}$'),
	CONSTRAINT "food_reservation_hash" CHECK ("food_reservation"."request_hash" ~ '^[a-f0-9]{64}$'),
	CONSTRAINT "food_reservation_note" CHECK (char_length("food_reservation"."note")<=300),
	CONSTRAINT "food_reservation_revision" CHECK ("food_reservation"."revision">=0)
);
--> statement-breakpoint
CREATE TABLE "food_reservation_event" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"edition_id" uuid NOT NULL,
	"reservation_id" uuid NOT NULL,
	"actor_id" text NOT NULL,
	"action" text NOT NULL,
	"from_state" text,
	"to_state" text NOT NULL,
	"command_key" uuid NOT NULL,
	"request_hash" text NOT NULL,
	"reason" text,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "food_event_command" UNIQUE("reservation_id","command_key"),
	CONSTRAINT "food_event_reason" CHECK ("food_reservation_event"."reason" is null or char_length("food_reservation_event"."reason")<=500),
	CONSTRAINT "food_event_hash" CHECK ("food_reservation_event"."request_hash" ~ '^[a-f0-9]{64}$')
);
--> statement-breakpoint
CREATE TABLE "food_reservation_line" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"edition_id" uuid NOT NULL,
	"reservation_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"variant_id" uuid,
	"option_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"quantity" integer NOT NULL,
	"portions" integer NOT NULL,
	"snapshot" jsonb NOT NULL,
	CONSTRAINT "food_line_quantities" CHECK ("food_reservation_line"."quantity" between 1 and 100 and "food_reservation_line"."portions">0)
);
--> statement-breakpoint
CREATE TABLE "food_slot" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"edition_id" uuid NOT NULL,
	"data" jsonb NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"capacity_orders" integer,
	"capacity_portions" integer,
	"revision" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "food_slot_scope" UNIQUE("edition_id","id"),
	CONSTRAINT "food_slot_dates" CHECK ("food_slot"."ends_at">"food_slot"."starts_at"),
	CONSTRAINT "food_slot_status" CHECK ("food_slot"."status" in ('draft','open','closed')),
	CONSTRAINT "food_slot_capacity" CHECK (("food_slot"."capacity_orders" is null or "food_slot"."capacity_orders">0) and ("food_slot"."capacity_portions" is null or "food_slot"."capacity_portions">0)),
	CONSTRAINT "food_slot_revision" CHECK ("food_slot"."revision">=0),
	CONSTRAINT "food_slot_data_status" CHECK ("food_slot"."data"->>'status'="food_slot"."status"),
	CONSTRAINT "food_slot_data_dates" CHECK (("food_slot"."data"->>'startsAt')::timestamptz="food_slot"."starts_at" and ("food_slot"."data"->>'endsAt')::timestamptz="food_slot"."ends_at"),
	CONSTRAINT "food_slot_data_capacity" CHECK (("food_slot"."data"->>'capacityOrders')::integer is not distinct from "food_slot"."capacity_orders" and ("food_slot"."data"->>'capacityPortions')::integer is not distinct from "food_slot"."capacity_portions")
);
--> statement-breakpoint
ALTER TABLE "food_category" ADD CONSTRAINT "food_category_edition_id_edition_id_fk" FOREIGN KEY ("edition_id") REFERENCES "public"."edition"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "food_configuration" ADD CONSTRAINT "food_configuration_edition_id_edition_id_fk" FOREIGN KEY ("edition_id") REFERENCES "public"."edition"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "food_media" ADD CONSTRAINT "food_media_media_id_media_asset_id_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media_asset"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "food_media" ADD CONSTRAINT "food_media_edition_id_edition_id_fk" FOREIGN KEY ("edition_id") REFERENCES "public"."edition"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "food_media" ADD CONSTRAINT "food_media_edition_id_product_id_food_product_edition_id_id_fk" FOREIGN KEY ("edition_id","product_id") REFERENCES "public"."food_product"("edition_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "food_media" ADD CONSTRAINT "food_media_edition_id_media_id_media_asset_edition_id_id_fk" FOREIGN KEY ("edition_id","media_id") REFERENCES "public"."media_asset"("edition_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "food_product" ADD CONSTRAINT "food_product_edition_id_edition_id_fk" FOREIGN KEY ("edition_id") REFERENCES "public"."edition"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "food_product" ADD CONSTRAINT "food_product_edition_id_draft_category_id_food_category_edition_id_id_fk" FOREIGN KEY ("edition_id","draft_category_id") REFERENCES "public"."food_category"("edition_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "food_product" ADD CONSTRAINT "food_product_edition_id_published_category_id_food_category_edition_id_id_fk" FOREIGN KEY ("edition_id","published_category_id") REFERENCES "public"."food_category"("edition_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "food_product" ADD CONSTRAINT "food_product_edition_id_draft_photo_id_media_asset_edition_id_id_fk" FOREIGN KEY ("edition_id","draft_photo_id") REFERENCES "public"."media_asset"("edition_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "food_product" ADD CONSTRAINT "food_product_edition_id_published_photo_id_media_asset_edition_id_id_fk" FOREIGN KEY ("edition_id","published_photo_id") REFERENCES "public"."media_asset"("edition_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "food_reservation" ADD CONSTRAINT "food_reservation_edition_id_edition_id_fk" FOREIGN KEY ("edition_id") REFERENCES "public"."edition"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "food_reservation" ADD CONSTRAINT "food_reservation_user_id_app_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "food_reservation" ADD CONSTRAINT "food_reservation_edition_id_slot_id_food_slot_edition_id_id_fk" FOREIGN KEY ("edition_id","slot_id") REFERENCES "public"."food_slot"("edition_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "food_reservation_event" ADD CONSTRAINT "food_reservation_event_edition_id_reservation_id_food_reservation_edition_id_id_fk" FOREIGN KEY ("edition_id","reservation_id") REFERENCES "public"."food_reservation"("edition_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "food_reservation_line" ADD CONSTRAINT "food_reservation_line_edition_id_reservation_id_food_reservation_edition_id_id_fk" FOREIGN KEY ("edition_id","reservation_id") REFERENCES "public"."food_reservation"("edition_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "food_reservation_line" ADD CONSTRAINT "food_reservation_line_edition_id_product_id_food_product_edition_id_id_fk" FOREIGN KEY ("edition_id","product_id") REFERENCES "public"."food_product"("edition_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "food_slot" ADD CONSTRAINT "food_slot_edition_id_edition_id_fk" FOREIGN KEY ("edition_id") REFERENCES "public"."edition"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "food_category_edition" ON "food_category" USING btree ("edition_id");--> statement-breakpoint
CREATE INDEX "food_media_edition" ON "food_media" USING btree ("edition_id");--> statement-breakpoint
CREATE INDEX "food_product_edition" ON "food_product" USING btree ("edition_id");--> statement-breakpoint
CREATE INDEX "food_reservation_kitchen" ON "food_reservation" USING btree ("edition_id","slot_id","state");--> statement-breakpoint
CREATE INDEX "food_reservation_owner" ON "food_reservation" USING btree ("user_id","edition_id","created_at");--> statement-breakpoint
CREATE INDEX "food_event_history" ON "food_reservation_event" USING btree ("reservation_id","created_at");--> statement-breakpoint
CREATE INDEX "food_line_stock" ON "food_reservation_line" USING btree ("product_id","variant_id");--> statement-breakpoint
CREATE INDEX "food_line_reservation" ON "food_reservation_line" USING btree ("reservation_id");--> statement-breakpoint
CREATE INDEX "food_slot_schedule" ON "food_slot" USING btree ("edition_id","status","starts_at");--> statement-breakpoint
