ALTER TABLE "form_version" ADD CONSTRAINT "form_version_tournament_id" UNIQUE("tournament_id","id");
--> statement-breakpoint
CREATE TABLE "entry_player" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"edition_id" uuid NOT NULL,
	"tournament_id" uuid NOT NULL,
	"entry_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"team_id" uuid,
	"position" text NOT NULL,
	"active" boolean DEFAULT false NOT NULL,
	"confirmed_at" timestamp with time zone,
	"eligibility_confirmed" boolean DEFAULT false NOT NULL,
	"regulation_hash" text,
	"withdrawn_at" timestamp with time zone,
	CONSTRAINT "entry_player_user" UNIQUE("entry_id","user_id"),
	CONSTRAINT "entry_player_position" CHECK ("entry_player"."position" in ('starter','substitute')),
	CONSTRAINT "entry_player_confirmation" CHECK (not "entry_player"."active" or ("entry_player"."confirmed_at" is not null and "entry_player"."eligibility_confirmed" and "entry_player"."regulation_hash" is not null))
);
--> statement-breakpoint
CREATE TABLE "event_registration" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"edition_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_by" text,
	CONSTRAINT "event_registration_user" UNIQUE("edition_id","user_id"),
	CONSTRAINT "event_registration_scope" UNIQUE("edition_id","id"),
	CONSTRAINT "event_registration_state_check" CHECK ("event_registration"."state" in ('pending','accepted','rejected','cancelled'))
);
--> statement-breakpoint
CREATE TABLE "form_response" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"edition_id" uuid NOT NULL,
	"tournament_id" uuid NOT NULL,
	"entry_id" uuid NOT NULL,
	"form_version_id" uuid NOT NULL,
	"user_id" text,
	"scope" text NOT NULL,
	"revision" integer NOT NULL,
	"answers" jsonb NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "form_response_scope" CHECK (("form_response"."scope"='individual' and "form_response"."user_id" is not null) or ("form_response"."scope"='collective' and "form_response"."user_id" is null))
);
--> statement-breakpoint
CREATE TABLE "notification" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"edition_id" uuid NOT NULL,
	"tournament_id" uuid,
	"team_id" uuid,
	"entry_id" uuid,
	"kind" text NOT NULL,
	"dedup_key" text NOT NULL,
	"data" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"read_at" timestamp with time zone,
	CONSTRAINT "notification_dedup" UNIQUE("user_id","dedup_key")
);
--> statement-breakpoint
CREATE TABLE "notification_outbox" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"notification_id" uuid NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"locked_at" timestamp with time zone,
	"lease_id" uuid,
	"sent_at" timestamp with time zone,
	"last_error_code" text,
	CONSTRAINT "notification_outbox_notification_id_unique" UNIQUE("notification_id"),
	CONSTRAINT "outbox_state" CHECK ("notification_outbox"."state" in ('pending','sending','sent','dead','discarded'))
);
--> statement-breakpoint
CREATE TABLE "registration_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"edition_id" uuid NOT NULL,
	"tournament_id" uuid,
	"event_registration_id" uuid,
	"team_id" uuid,
	"entry_id" uuid,
	"invitation_id" uuid,
	"actor_id" text,
	"action" text NOT NULL,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "regulation_acceptance" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"edition_id" uuid NOT NULL,
	"tournament_id" uuid,
	"hash" text NOT NULL,
	"snapshot" jsonb NOT NULL,
	"language" text NOT NULL,
	"accepted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "regulation_language" CHECK ("regulation_acceptance"."language" in ('fr','en'))
);
--> statement-breakpoint
CREATE TABLE "team" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"edition_id" uuid NOT NULL,
	"name" text NOT NULL,
	"name_key" text NOT NULL,
	"captain_user_id" text,
	"state" text DEFAULT 'active' NOT NULL,
	"logo_key" text,
	"logo_thumbnail_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "team_scope" UNIQUE("edition_id","id"),
	CONSTRAINT "team_state_check" CHECK ("team"."state" in ('active','dissolved')),
	CONSTRAINT "team_captain_required" CHECK ("team"."state"<>'active' or "team"."captain_user_id" is not null)
);
--> statement-breakpoint
CREATE TABLE "team_invitation" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"edition_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"invited_by" text NOT NULL,
	"target_user_id" text,
	"target_email_hash" text,
	"state" text DEFAULT 'pending' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"answered_at" timestamp with time zone,
	CONSTRAINT "team_invitation_scope" UNIQUE("edition_id","id"),
	CONSTRAINT "invitation_target" CHECK (("team_invitation"."target_user_id" is null) <> ("team_invitation"."target_email_hash" is null)),
	CONSTRAINT "invitation_state" CHECK ("team_invitation"."state" in ('pending','accepted','declined','revoked','expired'))
);
--> statement-breakpoint
CREATE TABLE "team_membership" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"edition_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	"left_at" timestamp with time zone,
	CONSTRAINT "team_membership_user" UNIQUE("team_id","user_id"),
	CONSTRAINT "team_membership_scope" UNIQUE("edition_id","team_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "tournament_entry" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"edition_id" uuid NOT NULL,
	"tournament_id" uuid NOT NULL,
	"individual_user_id" text,
	"team_id" uuid,
	"created_by" text NOT NULL,
	"mode" text NOT NULL,
	"state" text DEFAULT 'draft' NOT NULL,
	"form_version_id" uuid,
	"snapshot" jsonb NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"submitted_at" timestamp with time zone,
	"waitlisted_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_by" text,
	CONSTRAINT "entry_scope" UNIQUE("edition_id","tournament_id","id"),
	CONSTRAINT "entry_edition_scope" UNIQUE("edition_id","id"),
	CONSTRAINT "entry_tournament_scope" UNIQUE("tournament_id","id"),
	CONSTRAINT "entry_team_scope" UNIQUE("id","team_id"),
	CONSTRAINT "entry_state" CHECK ("tournament_entry"."state" in ('draft','pending','accepted','waitlisted','rejected','cancelled','disqualified')),
	CONSTRAINT "entry_owner" CHECK (("tournament_entry"."mode"='individual' and "tournament_entry"."individual_user_id" is not null and "tournament_entry"."team_id" is null) or ("tournament_entry"."mode" in ('duo','team') and "tournament_entry"."individual_user_id" is null and "tournament_entry"."team_id" is not null))
);
--> statement-breakpoint
ALTER TABLE "entry_player" ADD CONSTRAINT "entry_player_user_id_app_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entry_player" ADD CONSTRAINT "entry_player_edition_id_tournament_id_entry_id_tournament_entry_edition_id_tournament_id_id_fk" FOREIGN KEY ("edition_id","tournament_id","entry_id") REFERENCES "public"."tournament_entry"("edition_id","tournament_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entry_player" ADD CONSTRAINT "entry_player_entry_id_team_id_tournament_entry_id_team_id_fk" FOREIGN KEY ("entry_id","team_id") REFERENCES "public"."tournament_entry"("id","team_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entry_player" ADD CONSTRAINT "entry_player_edition_id_team_id_user_id_team_membership_edition_id_team_id_user_id_fk" FOREIGN KEY ("edition_id","team_id","user_id") REFERENCES "public"."team_membership"("edition_id","team_id","user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_registration" ADD CONSTRAINT "event_registration_edition_id_edition_id_fk" FOREIGN KEY ("edition_id") REFERENCES "public"."edition"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_registration" ADD CONSTRAINT "event_registration_user_id_app_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_registration" ADD CONSTRAINT "event_registration_decided_by_app_user_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "form_response" ADD CONSTRAINT "form_response_created_by_app_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "form_response" ADD CONSTRAINT "form_response_edition_id_tournament_id_entry_id_tournament_entry_edition_id_tournament_id_id_fk" FOREIGN KEY ("edition_id","tournament_id","entry_id") REFERENCES "public"."tournament_entry"("edition_id","tournament_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "form_response" ADD CONSTRAINT "form_response_tournament_id_form_version_id_form_version_tournament_id_id_fk" FOREIGN KEY ("tournament_id","form_version_id") REFERENCES "public"."form_version"("tournament_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "form_response" ADD CONSTRAINT "form_response_entry_id_user_id_entry_player_entry_id_user_id_fk" FOREIGN KEY ("entry_id","user_id") REFERENCES "public"."entry_player"("entry_id","user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_user_id_app_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_edition_id_edition_id_fk" FOREIGN KEY ("edition_id") REFERENCES "public"."edition"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_edition_id_tournament_id_tournament_edition_id_id_fk" FOREIGN KEY ("edition_id","tournament_id") REFERENCES "public"."tournament"("edition_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_edition_id_team_id_team_edition_id_id_fk" FOREIGN KEY ("edition_id","team_id") REFERENCES "public"."team"("edition_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_edition_id_entry_id_tournament_entry_edition_id_id_fk" FOREIGN KEY ("edition_id","entry_id") REFERENCES "public"."tournament_entry"("edition_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_outbox" ADD CONSTRAINT "notification_outbox_notification_id_notification_id_fk" FOREIGN KEY ("notification_id") REFERENCES "public"."notification"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registration_history" ADD CONSTRAINT "registration_history_edition_id_edition_id_fk" FOREIGN KEY ("edition_id") REFERENCES "public"."edition"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registration_history" ADD CONSTRAINT "registration_history_actor_id_app_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registration_history" ADD CONSTRAINT "registration_history_edition_id_tournament_id_tournament_edition_id_id_fk" FOREIGN KEY ("edition_id","tournament_id") REFERENCES "public"."tournament"("edition_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registration_history" ADD CONSTRAINT "registration_history_edition_id_event_registration_id_event_registration_edition_id_id_fk" FOREIGN KEY ("edition_id","event_registration_id") REFERENCES "public"."event_registration"("edition_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registration_history" ADD CONSTRAINT "registration_history_edition_id_team_id_team_edition_id_id_fk" FOREIGN KEY ("edition_id","team_id") REFERENCES "public"."team"("edition_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registration_history" ADD CONSTRAINT "registration_history_edition_id_entry_id_tournament_entry_edition_id_id_fk" FOREIGN KEY ("edition_id","entry_id") REFERENCES "public"."tournament_entry"("edition_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registration_history" ADD CONSTRAINT "registration_history_edition_id_invitation_id_team_invitation_edition_id_id_fk" FOREIGN KEY ("edition_id","invitation_id") REFERENCES "public"."team_invitation"("edition_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "regulation_acceptance" ADD CONSTRAINT "regulation_acceptance_user_id_app_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "regulation_acceptance" ADD CONSTRAINT "regulation_acceptance_edition_id_edition_id_fk" FOREIGN KEY ("edition_id") REFERENCES "public"."edition"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "regulation_acceptance" ADD CONSTRAINT "regulation_acceptance_edition_id_tournament_id_tournament_edition_id_id_fk" FOREIGN KEY ("edition_id","tournament_id") REFERENCES "public"."tournament"("edition_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team" ADD CONSTRAINT "team_edition_id_edition_id_fk" FOREIGN KEY ("edition_id") REFERENCES "public"."edition"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team" ADD CONSTRAINT "team_captain_user_id_app_user_id_fk" FOREIGN KEY ("captain_user_id") REFERENCES "public"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_invitation" ADD CONSTRAINT "team_invitation_invited_by_app_user_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_invitation" ADD CONSTRAINT "team_invitation_target_user_id_app_user_id_fk" FOREIGN KEY ("target_user_id") REFERENCES "public"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_invitation" ADD CONSTRAINT "team_invitation_edition_id_team_id_team_edition_id_id_fk" FOREIGN KEY ("edition_id","team_id") REFERENCES "public"."team"("edition_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_membership" ADD CONSTRAINT "team_membership_user_id_app_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_membership" ADD CONSTRAINT "team_membership_edition_id_team_id_team_edition_id_id_fk" FOREIGN KEY ("edition_id","team_id") REFERENCES "public"."team"("edition_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tournament_entry" ADD CONSTRAINT "tournament_entry_individual_user_id_app_user_id_fk" FOREIGN KEY ("individual_user_id") REFERENCES "public"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tournament_entry" ADD CONSTRAINT "tournament_entry_created_by_app_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tournament_entry" ADD CONSTRAINT "tournament_entry_decided_by_app_user_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tournament_entry" ADD CONSTRAINT "tournament_entry_edition_id_tournament_id_tournament_edition_id_id_fk" FOREIGN KEY ("edition_id","tournament_id") REFERENCES "public"."tournament"("edition_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tournament_entry" ADD CONSTRAINT "tournament_entry_edition_id_team_id_team_edition_id_id_fk" FOREIGN KEY ("edition_id","team_id") REFERENCES "public"."team"("edition_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tournament_entry" ADD CONSTRAINT "tournament_entry_tournament_id_form_version_id_form_version_tournament_id_id_fk" FOREIGN KEY ("tournament_id","form_version_id") REFERENCES "public"."form_version"("tournament_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "entry_player_active" ON "entry_player" USING btree ("tournament_id","user_id") WHERE "entry_player"."active";--> statement-breakpoint
CREATE INDEX "entry_player_personal" ON "entry_player" USING btree ("user_id","entry_id");--> statement-breakpoint
CREATE INDEX "event_registration_state" ON "event_registration" USING btree ("edition_id","state");--> statement-breakpoint
CREATE UNIQUE INDEX "form_response_revision" ON "form_response" USING btree ("entry_id","form_version_id","scope",coalesce("user_id",''),"revision");--> statement-breakpoint
CREATE INDEX "notification_inbox" ON "notification" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "outbox_dispatch" ON "notification_outbox" USING btree ("state","next_attempt_at");--> statement-breakpoint
CREATE INDEX "registration_history_scope" ON "registration_history" USING btree ("edition_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "regulation_acceptance_version" ON "regulation_acceptance" USING btree ("user_id","edition_id",coalesce("tournament_id",'00000000-0000-0000-0000-000000000000'::uuid),"hash");--> statement-breakpoint
CREATE UNIQUE INDEX "team_active_name" ON "team" USING btree ("edition_id","name_key") WHERE "team"."state"='active';--> statement-breakpoint
CREATE INDEX "team_captain" ON "team" USING btree ("captain_user_id");--> statement-breakpoint
CREATE INDEX "invitation_recipient" ON "team_invitation" USING btree ("target_user_id","state");--> statement-breakpoint
CREATE INDEX "invitation_email_recipient" ON "team_invitation" USING btree ("target_email_hash","state");--> statement-breakpoint
CREATE INDEX "invitation_team" ON "team_invitation" USING btree ("team_id","state");--> statement-breakpoint
CREATE INDEX "team_membership_user_index" ON "team_membership" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "entry_active_individual" ON "tournament_entry" USING btree ("tournament_id","individual_user_id") WHERE "tournament_entry"."state" in ('draft','pending','accepted','waitlisted');--> statement-breakpoint
CREATE UNIQUE INDEX "entry_active_team" ON "tournament_entry" USING btree ("tournament_id","team_id") WHERE "tournament_entry"."state" in ('draft','pending','accepted','waitlisted');--> statement-breakpoint
CREATE INDEX "entry_capacity" ON "tournament_entry" USING btree ("tournament_id","state","waitlisted_at","id");--> statement-breakpoint
