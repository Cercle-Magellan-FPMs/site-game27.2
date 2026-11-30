-- Append-only money movements. Reversals and adjustments never rewrite a receipt.
CREATE FUNCTION game_finance_immutable() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Immutable financial or attendance record'; END $$;
--> statement-breakpoint
CREATE TRIGGER immutable_transaction BEFORE UPDATE OR DELETE ON payment_transaction FOR EACH ROW EXECUTE FUNCTION game_finance_immutable();
--> statement-breakpoint
CREATE TRIGGER immutable_allocation BEFORE UPDATE OR DELETE ON payment_allocation FOR EACH ROW EXECUTE FUNCTION game_finance_immutable();
--> statement-breakpoint
CREATE TRIGGER immutable_adjustment BEFORE UPDATE OR DELETE ON financial_adjustment FOR EACH ROW EXECUTE FUNCTION game_finance_immutable();
--> statement-breakpoint
CREATE TRIGGER immutable_order_item BEFORE UPDATE OR DELETE ON order_item FOR EACH ROW EXECUTE FUNCTION game_finance_immutable();
--> statement-breakpoint
CREATE TRIGGER immutable_price_snapshot BEFORE UPDATE OR DELETE ON tournament_price_snapshot FOR EACH ROW EXECUTE FUNCTION game_finance_immutable();
--> statement-breakpoint
CREATE TRIGGER immutable_attendance BEFORE UPDATE OR DELETE ON check_in_event FOR EACH ROW EXECUTE FUNCTION game_finance_immutable();
--> statement-breakpoint
CREATE FUNCTION game_refund_immutable() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF OLD.state='executed' OR TG_OP='DELETE' THEN RAISE EXCEPTION 'Immutable executed refund'; END IF; IF NEW.amount_cents<>OLD.amount_cents OR NEW.order_id<>OLD.order_id OR NEW.edition_id<>OLD.edition_id THEN RAISE EXCEPTION 'Refund obligation is immutable'; END IF; RETURN NEW; END $$;
--> statement-breakpoint
CREATE TRIGGER immutable_executed_refund BEFORE UPDATE OR DELETE ON refund FOR EACH ROW EXECUTE FUNCTION game_refund_immutable();
--> statement-breakpoint
CREATE FUNCTION game_validate_allocation() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE t payment_transaction; o financial_order; total bigint; paid bigint; reserved bigint;
BEGIN
SELECT * INTO t FROM payment_transaction WHERE id=NEW.transaction_id FOR UPDATE;
SELECT * INTO o FROM financial_order WHERE id=NEW.order_id FOR UPDATE;
IF o.currency<>t.currency OR sign(NEW.amount_cents)<>sign(t.amount_cents) THEN RAISE EXCEPTION 'Allocation currency or sign mismatch'; END IF;
SELECT coalesce(sum(amount_cents),0) INTO total FROM payment_allocation WHERE transaction_id=t.id;
IF (t.amount_cents>0 AND total>t.amount_cents) OR (t.amount_cents<0 AND total<t.amount_cents) THEN RAISE EXCEPTION 'Allocation exceeds transaction'; END IF;
SELECT coalesce(sum(amount_cents),0) INTO paid FROM payment_allocation WHERE order_id=o.id;
SELECT coalesce(sum(amount_cents),0) INTO reserved FROM refund WHERE order_id=o.id AND state IN ('approved','executed');
IF reserved>paid THEN RAISE EXCEPTION 'Allocation reversal would exceed refunded funds'; END IF;
RETURN NEW;
END $$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER allocation_capacity AFTER INSERT ON payment_allocation DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION game_validate_allocation();
--> statement-breakpoint
CREATE FUNCTION game_validate_refund() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE paid bigint; reserved bigint;
BEGIN
PERFORM 1 FROM financial_order WHERE id=NEW.order_id FOR UPDATE;
SELECT coalesce(sum(amount_cents),0) INTO paid FROM payment_allocation WHERE order_id=NEW.order_id;
SELECT coalesce(sum(amount_cents),0) INTO reserved FROM refund WHERE order_id=NEW.order_id AND state IN ('approved','executed');
IF reserved>paid THEN RAISE EXCEPTION 'Refund exceeds received funds'; END IF;
RETURN NEW;
END $$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER refund_capacity AFTER INSERT OR UPDATE ON refund DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION game_validate_refund();
--> statement-breakpoint
CREATE FUNCTION game_financial_relations() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
IF TG_TABLE_NAME='financial_adjustment' THEN
 IF NEW.item_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM order_item WHERE id=NEW.item_id AND order_id=NEW.order_id) THEN RAISE EXCEPTION 'Adjustment item mismatch'; END IF;
ELSIF TG_TABLE_NAME='check_in_event' THEN
 IF NOT EXISTS(SELECT 1 FROM ticket WHERE id=NEW.ticket_id AND user_id=NEW.user_id AND edition_id=NEW.edition_id) THEN RAISE EXCEPTION 'Attendance participant mismatch'; END IF;
END IF; RETURN NEW; END $$;
--> statement-breakpoint
CREATE TRIGGER adjustment_relation BEFORE INSERT ON financial_adjustment FOR EACH ROW EXECUTE FUNCTION game_financial_relations();
--> statement-breakpoint
CREATE TRIGGER attendance_relation BEFORE INSERT ON check_in_event FOR EACH ROW EXECUTE FUNCTION game_financial_relations();

--> statement-breakpoint
CREATE FUNCTION game_validate_reversal() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE original payment_transaction;
BEGIN IF NEW.reverses_id IS NOT NULL THEN
SELECT * INTO original FROM payment_transaction WHERE id=NEW.reverses_id;
IF original.reverses_id IS NOT NULL OR original.amount_cents<>-NEW.amount_cents OR original.currency<>NEW.currency THEN RAISE EXCEPTION 'Invalid compensating transaction'; END IF;
END IF; RETURN NEW; END $$;
--> statement-breakpoint
CREATE TRIGGER validate_reversal BEFORE INSERT ON payment_transaction FOR EACH ROW EXECUTE FUNCTION game_validate_reversal();
