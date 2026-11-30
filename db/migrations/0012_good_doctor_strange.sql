ALTER TABLE "financial_order" ADD COLUMN "exception_state" text DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE "financial_order" ADD COLUMN "exception_reason" text;