CREATE TABLE "check_in_event" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"edition_id" uuid NOT NULL,
	"ticket_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"action" text NOT NULL,
	"method" text NOT NULL,
	"idempotency_key" uuid NOT NULL,
	"reason" text NOT NULL,
	"actor_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "checkin_idempotency" UNIQUE("edition_id","idempotency_key"),
	CONSTRAINT "checkin_action" CHECK ("check_in_event"."action" in ('arrive','exit','undo')),
	CONSTRAINT "checkin_method" CHECK ("check_in_event"."method" in ('qr','reference','search','correction'))
);
--> statement-breakpoint
CREATE TABLE "financial_adjustment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"edition_id" uuid NOT NULL,
	"order_id" uuid NOT NULL,
	"item_id" uuid,
	"amount_cents" integer NOT NULL,
	"kind" text NOT NULL,
	"idempotency_key" uuid NOT NULL,
	"reason" text NOT NULL,
	"actor_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "adjustment_idempotency" UNIQUE("edition_id","idempotency_key"),
	CONSTRAINT "adjustment_kind" CHECK ("financial_adjustment"."kind" in ('tariff','discount','waiver','correction'))
);
--> statement-breakpoint
CREATE TABLE "financial_order" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"edition_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"reference" text NOT NULL,
	"currency" text NOT NULL,
	"pricing_complete" boolean DEFAULT false NOT NULL,
	"deadline" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "financial_order_reference_unique" UNIQUE("reference"),
	CONSTRAINT "order_person" UNIQUE("edition_id","user_id"),
	CONSTRAINT "order_scope" UNIQUE("edition_id","id"),
	CONSTRAINT "order_currency" CHECK ("financial_order"."currency" ~ '^[A-Z]{3}$')
);
--> statement-breakpoint
CREATE TABLE "order_item" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"edition_id" uuid NOT NULL,
	"order_id" uuid NOT NULL,
	"source_key" text NOT NULL,
	"tournament_id" uuid,
	"amount_cents" integer NOT NULL,
	"snapshot" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "item_source" UNIQUE("order_id","source_key"),
	CONSTRAINT "item_scope" UNIQUE("edition_id","id"),
	CONSTRAINT "item_nonnegative" CHECK ("order_item"."amount_cents" >= 0)
);
--> statement-breakpoint
CREATE TABLE "payment_allocation" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"edition_id" uuid NOT NULL,
	"transaction_id" uuid NOT NULL,
	"order_id" uuid NOT NULL,
	"amount_cents" integer NOT NULL,
	"idempotency_key" uuid NOT NULL,
	"actor_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "allocation_idempotency" UNIQUE("edition_id","idempotency_key"),
	CONSTRAINT "allocation_nonzero" CHECK ("payment_allocation"."amount_cents"<>0)
);
--> statement-breakpoint
CREATE TABLE "payment_configuration" (
	"edition_id" uuid PRIMARY KEY NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"data" jsonb NOT NULL,
	"updated_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payment_transaction" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"edition_id" uuid NOT NULL,
	"amount_cents" integer NOT NULL,
	"currency" text NOT NULL,
	"method" text NOT NULL,
	"reference" text NOT NULL,
	"idempotency_key" uuid NOT NULL,
	"reverses_id" uuid,
	"actor_id" text NOT NULL,
	"reason" text NOT NULL,
	"received_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "transaction_idempotency" UNIQUE("edition_id","idempotency_key"),
	CONSTRAINT "transaction_scope" UNIQUE("edition_id","id"),
	CONSTRAINT "transaction_reversal" UNIQUE("reverses_id"),
	CONSTRAINT "transaction_amount" CHECK (("payment_transaction"."amount_cents">0 and "payment_transaction"."reverses_id" is null) or ("payment_transaction"."amount_cents"<0 and "payment_transaction"."reverses_id" is not null)),
	CONSTRAINT "transaction_method" CHECK ("payment_transaction"."method" in ('bank','cash','correction'))
);
--> statement-breakpoint
CREATE TABLE "refund" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"edition_id" uuid NOT NULL,
	"order_id" uuid NOT NULL,
	"amount_cents" integer NOT NULL,
	"state" text DEFAULT 'requested' NOT NULL,
	"request_key" uuid NOT NULL,
	"execution_key" uuid,
	"reason" text NOT NULL,
	"requested_by" text NOT NULL,
	"decided_by" text,
	"executed_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"executed_at" timestamp with time zone,
	CONSTRAINT "refund_execution_key_unique" UNIQUE("execution_key"),
	CONSTRAINT "refund_idempotency" UNIQUE("edition_id","request_key"),
	CONSTRAINT "refund_amount" CHECK ("refund"."amount_cents">0),
	CONSTRAINT "refund_state" CHECK ("refund"."state" in ('requested','approved','rejected','executed')),
	CONSTRAINT "refund_execution" CHECK (("refund"."state"='executed')=("refund"."executed_at" is not null and "refund"."execution_key" is not null and "refund"."executed_by" is not null))
);
--> statement-breakpoint
CREATE TABLE "ticket" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"edition_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"reference" text NOT NULL,
	"token_hash" text NOT NULL,
	"token_ciphertext" text NOT NULL,
	"state" text DEFAULT 'valid' NOT NULL,
	"generation" integer DEFAULT 1 NOT NULL,
	"issued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "ticket_reference_unique" UNIQUE("reference"),
	CONSTRAINT "ticket_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "ticket_person" UNIQUE("edition_id","user_id"),
	CONSTRAINT "ticket_scope" UNIQUE("edition_id","id"),
	CONSTRAINT "ticket_state" CHECK ("ticket"."state" in ('valid','revoked'))
);
--> statement-breakpoint
CREATE TABLE "tournament_price_snapshot" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"edition_id" uuid NOT NULL,
	"tournament_id" uuid NOT NULL,
	"entry_id" uuid NOT NULL,
	"data" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tournament_price_snapshot_entry_id_unique" UNIQUE("entry_id")
);
--> statement-breakpoint
ALTER TABLE "check_in_event" ADD CONSTRAINT "check_in_event_user_id_app_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "check_in_event" ADD CONSTRAINT "check_in_event_actor_id_app_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "check_in_event" ADD CONSTRAINT "check_in_event_edition_id_ticket_id_ticket_edition_id_id_fk" FOREIGN KEY ("edition_id","ticket_id") REFERENCES "public"."ticket"("edition_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financial_adjustment" ADD CONSTRAINT "financial_adjustment_actor_id_app_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financial_adjustment" ADD CONSTRAINT "financial_adjustment_edition_id_order_id_financial_order_edition_id_id_fk" FOREIGN KEY ("edition_id","order_id") REFERENCES "public"."financial_order"("edition_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financial_adjustment" ADD CONSTRAINT "financial_adjustment_edition_id_item_id_order_item_edition_id_id_fk" FOREIGN KEY ("edition_id","item_id") REFERENCES "public"."order_item"("edition_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financial_order" ADD CONSTRAINT "financial_order_edition_id_edition_id_fk" FOREIGN KEY ("edition_id") REFERENCES "public"."edition"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financial_order" ADD CONSTRAINT "financial_order_user_id_app_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_item" ADD CONSTRAINT "order_item_edition_id_order_id_financial_order_edition_id_id_fk" FOREIGN KEY ("edition_id","order_id") REFERENCES "public"."financial_order"("edition_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_item" ADD CONSTRAINT "order_item_edition_id_tournament_id_tournament_edition_id_id_fk" FOREIGN KEY ("edition_id","tournament_id") REFERENCES "public"."tournament"("edition_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_allocation" ADD CONSTRAINT "payment_allocation_actor_id_app_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_allocation" ADD CONSTRAINT "payment_allocation_edition_id_order_id_financial_order_edition_id_id_fk" FOREIGN KEY ("edition_id","order_id") REFERENCES "public"."financial_order"("edition_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_allocation" ADD CONSTRAINT "payment_allocation_edition_id_transaction_id_payment_transaction_edition_id_id_fk" FOREIGN KEY ("edition_id","transaction_id") REFERENCES "public"."payment_transaction"("edition_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_configuration" ADD CONSTRAINT "payment_configuration_edition_id_edition_id_fk" FOREIGN KEY ("edition_id") REFERENCES "public"."edition"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_configuration" ADD CONSTRAINT "payment_configuration_updated_by_app_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_transaction" ADD CONSTRAINT "payment_transaction_edition_id_edition_id_fk" FOREIGN KEY ("edition_id") REFERENCES "public"."edition"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_transaction" ADD CONSTRAINT "payment_transaction_actor_id_app_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_transaction" ADD CONSTRAINT "payment_transaction_edition_id_reverses_id_payment_transaction_edition_id_id_fk" FOREIGN KEY ("edition_id","reverses_id") REFERENCES "public"."payment_transaction"("edition_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refund" ADD CONSTRAINT "refund_requested_by_app_user_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refund" ADD CONSTRAINT "refund_decided_by_app_user_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refund" ADD CONSTRAINT "refund_executed_by_app_user_id_fk" FOREIGN KEY ("executed_by") REFERENCES "public"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refund" ADD CONSTRAINT "refund_edition_id_order_id_financial_order_edition_id_id_fk" FOREIGN KEY ("edition_id","order_id") REFERENCES "public"."financial_order"("edition_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_edition_id_user_id_event_registration_edition_id_user_id_fk" FOREIGN KEY ("edition_id","user_id") REFERENCES "public"."event_registration"("edition_id","user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tournament_price_snapshot" ADD CONSTRAINT "tournament_price_snapshot_edition_id_tournament_id_entry_id_tournament_entry_edition_id_tournament_id_id_fk" FOREIGN KEY ("edition_id","tournament_id","entry_id") REFERENCES "public"."tournament_entry"("edition_id","tournament_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "checkin_person" ON "check_in_event" USING btree ("edition_id","user_id","created_at");--> statement-breakpoint
CREATE INDEX "adjustment_order" ON "financial_adjustment" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "allocation_order" ON "payment_allocation" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "transaction_reference" ON "payment_transaction" USING btree ("edition_id","reference");--> statement-breakpoint
CREATE INDEX "refund_order" ON "refund" USING btree ("order_id");