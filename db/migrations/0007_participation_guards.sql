ALTER TABLE team ADD CONSTRAINT team_confirmed_captain_fk
 FOREIGN KEY (id,captain_user_id) REFERENCES team_membership(team_id,user_id) DEFERRABLE INITIALLY DEFERRED;
--> statement-breakpoint
CREATE FUNCTION game_check_team_captain() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target uuid;
BEGIN
 IF TG_TABLE_NAME='team' THEN target=NEW.id;
 ELSIF TG_TABLE_NAME='team_membership' THEN target=COALESCE(NEW.team_id,OLD.team_id);
 END IF;
 IF EXISTS (
  SELECT 1 FROM team t WHERE t.state='active'
   AND ((TG_TABLE_NAME='app_user' AND t.captain_user_id=NEW.id::text) OR (TG_TABLE_NAME<>'app_user' AND t.id=target))
   AND NOT EXISTS (SELECT 1 FROM team_membership m JOIN app_user u ON u.id=m.user_id
     WHERE m.team_id=t.id AND m.user_id=t.captain_user_id AND m.left_at IS NULL
      AND u.email_verified AND u.disabled_at IS NULL AND u.deletion_requested_at IS NULL)
 ) THEN RAISE EXCEPTION 'Active team requires one confirmed available captain' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER team_captain_guard AFTER INSERT OR UPDATE ON team DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION game_check_team_captain();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER membership_captain_guard AFTER INSERT OR UPDATE OR DELETE ON team_membership DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION game_check_team_captain();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER user_captain_guard AFTER UPDATE OF disabled_at,email_verified,deletion_requested_at ON app_user DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION game_check_team_captain();
--> statement-breakpoint
CREATE FUNCTION game_check_entry_player() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE invalid boolean; target uuid;
BEGIN
 IF TG_TABLE_NAME='entry_player' THEN target=NEW.entry_id; ELSE target=NEW.id; END IF;
 SELECT EXISTS(SELECT 1 FROM entry_player p JOIN tournament_entry e ON e.id=p.entry_id WHERE p.entry_id=target AND
  ((e.mode='individual' AND (p.user_id<>e.individual_user_id OR p.team_id IS NOT NULL OR p.position<>'starter')) OR
   (e.mode<>'individual' AND p.team_id IS DISTINCT FROM e.team_id) OR
   (p.active AND e.state NOT IN ('draft','pending','accepted','waitlisted')))) INTO invalid;
 IF invalid THEN RAISE EXCEPTION 'Entry player does not match its entry' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER entry_player_shape AFTER INSERT OR UPDATE ON entry_player DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION game_check_entry_player();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER entry_players_parent AFTER UPDATE ON tournament_entry DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION game_check_entry_player();
--> statement-breakpoint
CREATE FUNCTION game_preserve_registration_evidence() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Registration evidence is append-only' USING ERRCODE='23000'; END $$;
--> statement-breakpoint
CREATE TRIGGER regulation_evidence_immutable BEFORE UPDATE OR DELETE ON regulation_acceptance FOR EACH ROW EXECUTE FUNCTION game_preserve_registration_evidence();
--> statement-breakpoint
CREATE TRIGGER response_evidence_immutable BEFORE UPDATE OR DELETE ON form_response FOR EACH ROW EXECUTE FUNCTION game_preserve_registration_evidence();
--> statement-breakpoint
CREATE TRIGGER registration_history_immutable BEFORE UPDATE OR DELETE ON registration_history FOR EACH ROW EXECUTE FUNCTION game_preserve_registration_evidence();
