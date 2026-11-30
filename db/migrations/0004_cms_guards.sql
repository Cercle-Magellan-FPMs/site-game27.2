CREATE FUNCTION game_protect_published_form() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.state='published' THEN RAISE EXCEPTION 'Published form versions are immutable' USING ERRCODE='23000'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER form_version_immutable BEFORE UPDATE OR DELETE ON form_version FOR EACH ROW EXECUTE FUNCTION game_protect_published_form();
--> statement-breakpoint
ALTER TABLE media_asset ADD CONSTRAINT media_proof_fk FOREIGN KEY (proof_id) REFERENCES media_asset(id);
