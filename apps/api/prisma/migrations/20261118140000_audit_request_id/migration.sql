-- Audit trail correlation + alert queries (VULN-15). Additive only.
ALTER TABLE "audit_logs" ADD COLUMN "request_id" TEXT;
CREATE INDEX "audit_logs_action_at_idx" ON "audit_logs"("action", "at");
