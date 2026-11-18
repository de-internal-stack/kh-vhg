-- Raw inbound webhook deliveries (Base Service PO feed). Kept for audit/replay.
CREATE TABLE "webhook_events" (
  "id" UUID NOT NULL,
  "source" TEXT NOT NULL,
  "event_key" TEXT NOT NULL,
  "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "content_type" TEXT,
  "headers" JSONB NOT NULL DEFAULT '{}',
  "payload" JSONB,
  "raw_body" TEXT,
  "status" TEXT NOT NULL DEFAULT 'received',
  "error" TEXT,
  "po_ids" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "processed_at" TIMESTAMPTZ(3),
  CONSTRAINT "webhook_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "webhook_events_status_chk" CHECK ("status" IN ('received','processed','partial','ignored','failed'))
);
CREATE UNIQUE INDEX "webhook_events_source_event_key_key" ON "webhook_events"("source", "event_key");
CREATE INDEX "webhook_events_received_at_idx" ON "webhook_events"("received_at");
