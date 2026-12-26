-- Makes gate_logs append-only: any UPDATE or DELETE raises an error.
-- Apply AFTER migrations with:  npm run db:immutable
CREATE OR REPLACE FUNCTION prevent_gate_log_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'gate_logs is an append-only audit trail (% not allowed)', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS gate_logs_immutable ON gate_logs;
CREATE TRIGGER gate_logs_immutable
  BEFORE UPDATE OR DELETE ON gate_logs
  FOR EACH ROW EXECUTE FUNCTION prevent_gate_log_mutation();
