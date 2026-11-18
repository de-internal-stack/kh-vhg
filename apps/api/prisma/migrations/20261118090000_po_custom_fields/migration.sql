-- Additive: keep every custom field the PO source (Base Service) sends.
ALTER TABLE purchase_orders ADD COLUMN custom_fields jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE purchase_orders ADD COLUMN source_url text;
ALTER TABLE po_lines ADD COLUMN attrs jsonb NOT NULL DEFAULT '[]'::jsonb;
