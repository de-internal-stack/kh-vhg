-- Global change sequence used as the sync cursor (must exist before tables).
CREATE SEQUENCE IF NOT EXISTS "change_seq";

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('admin', 'lead', 'qc', 'mer');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "initials" TEXT NOT NULL,
    "color" TEXT NOT NULL DEFAULT '#6b7280',
    "org" TEXT,
    "password_hash" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "auth_version" INTEGER NOT NULL DEFAULT 1,
    "version" INTEGER NOT NULL DEFAULT 1,
    "seq" BIGINT NOT NULL DEFAULT nextval('change_seq'),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "user_agent" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_orders" (
    "id" TEXT NOT NULL,
    "product" TEXT NOT NULL,
    "factory" TEXT NOT NULL,
    "buyer" TEXT NOT NULL,
    "etd" DATE,
    "qty" INTEGER NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 1,
    "seq" BIGINT NOT NULL DEFAULT nextval('change_seq'),
    "deleted_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "purchase_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "po_lines" (
    "id" UUID NOT NULL,
    "po_id" TEXT NOT NULL,
    "no" INTEGER NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "qty" INTEGER NOT NULL,
    "unit" TEXT NOT NULL,

    CONSTRAINT "po_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inspections" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "po_id" TEXT NOT NULL,
    "assigned_to" TEXT,
    "created_by" TEXT,
    "status" TEXT NOT NULL,
    "due_date" TIMESTAMPTZ(3),
    "submitted_at" TIMESTAMPTZ(3),
    "approved_at" TIMESTAMPTZ(3),
    "followers" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "po_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "payload" JSONB NOT NULL,
    "field_versions" JSONB NOT NULL DEFAULT '{}',
    "version" INTEGER NOT NULL DEFAULT 1,
    "seq" BIGINT NOT NULL DEFAULT nextval('change_seq'),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" TEXT,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "inspections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ncrs" (
    "id" TEXT NOT NULL,
    "insp_id" TEXT,
    "po_id" TEXT,
    "severity" TEXT,
    "status" TEXT NOT NULL,
    "created_by" TEXT,
    "followers" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "payload" JSONB NOT NULL,
    "field_versions" JSONB NOT NULL DEFAULT '{}',
    "version" INTEGER NOT NULL DEFAULT 1,
    "seq" BIGINT NOT NULL DEFAULT nextval('change_seq'),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" TEXT,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "ncrs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "capas" (
    "id" TEXT NOT NULL,
    "ncr_id" TEXT,
    "po_id" TEXT,
    "status" TEXT NOT NULL,
    "responsible" TEXT,
    "payload" JSONB NOT NULL,
    "field_versions" JSONB NOT NULL DEFAULT '{}',
    "version" INTEGER NOT NULL DEFAULT 1,
    "seq" BIGINT NOT NULL DEFAULT nextval('change_seq'),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" TEXT,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "capas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "container_loads" (
    "id" TEXT NOT NULL,
    "po_id" TEXT,
    "assigned_to" TEXT,
    "status" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "field_versions" JSONB NOT NULL DEFAULT '{}',
    "version" INTEGER NOT NULL DEFAULT 1,
    "seq" BIGINT NOT NULL DEFAULT nextval('change_seq'),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" TEXT,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "container_loads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "to_user" TEXT NOT NULL,
    "read" BOOLEAN NOT NULL DEFAULT false,
    "payload" JSONB NOT NULL,
    "field_versions" JSONB NOT NULL DEFAULT '{}',
    "version" INTEGER NOT NULL DEFAULT 1,
    "seq" BIGINT NOT NULL DEFAULT nextval('change_seq'),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" TEXT,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ship_exceptions" (
    "id" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "field_versions" JSONB NOT NULL DEFAULT '{}',
    "version" INTEGER NOT NULL DEFAULT 1,
    "seq" BIGINT NOT NULL DEFAULT nextval('change_seq'),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" TEXT,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "ship_exceptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attachments" (
    "id" UUID NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "original_filename" TEXT,
    "object_key" TEXT,
    "thumbnail_key" TEXT,
    "mime_type" TEXT,
    "size_bytes" INTEGER,
    "width" INTEGER,
    "height" INTEGER,
    "checksum" TEXT,
    "caption" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "uploaded_by" TEXT NOT NULL,
    "upload_status" TEXT NOT NULL DEFAULT 'pending',
    "unreferenced_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "attachments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "processed_mutations" (
    "mutation_id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "result" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "processed_mutations_pkey" PRIMARY KEY ("mutation_id")
);

-- CreateTable
CREATE TABLE "sync_conflicts" (
    "id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "collection" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "base_version" INTEGER NOT NULL,
    "server_version" INTEGER NOT NULL,
    "fields" TEXT[],
    "client_payload" JSONB NOT NULL,
    "server_payload" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMPTZ(3),
    "resolution" TEXT,

    CONSTRAINT "sync_conflicts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" BIGSERIAL NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "user_id" TEXT,
    "action" TEXT NOT NULL,
    "entity_type" TEXT,
    "entity_id" TEXT,
    "detail" JSONB,
    "ip" TEXT,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");

-- CreateIndex
CREATE INDEX "users_seq_idx" ON "users"("seq");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_token_hash_key" ON "sessions"("token_hash");

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

-- CreateIndex
CREATE INDEX "purchase_orders_seq_idx" ON "purchase_orders"("seq");

-- CreateIndex
CREATE UNIQUE INDEX "po_lines_po_id_no_key" ON "po_lines"("po_id", "no");

-- CreateIndex
CREATE INDEX "inspections_seq_idx" ON "inspections"("seq");

-- CreateIndex
CREATE INDEX "inspections_assigned_to_status_idx" ON "inspections"("assigned_to", "status");

-- CreateIndex
CREATE INDEX "inspections_po_id_idx" ON "inspections"("po_id");

-- CreateIndex
CREATE INDEX "inspections_status_idx" ON "inspections"("status");

-- CreateIndex
CREATE INDEX "ncrs_seq_idx" ON "ncrs"("seq");

-- CreateIndex
CREATE INDEX "ncrs_po_id_idx" ON "ncrs"("po_id");

-- CreateIndex
CREATE INDEX "ncrs_status_idx" ON "ncrs"("status");

-- CreateIndex
CREATE INDEX "capas_seq_idx" ON "capas"("seq");

-- CreateIndex
CREATE INDEX "capas_ncr_id_idx" ON "capas"("ncr_id");

-- CreateIndex
CREATE INDEX "container_loads_seq_idx" ON "container_loads"("seq");

-- CreateIndex
CREATE INDEX "notifications_to_user_seq_idx" ON "notifications"("to_user", "seq");

-- CreateIndex
CREATE INDEX "notifications_seq_idx" ON "notifications"("seq");

-- CreateIndex
CREATE INDEX "ship_exceptions_seq_idx" ON "ship_exceptions"("seq");

-- CreateIndex
CREATE INDEX "attachments_entity_type_entity_id_idx" ON "attachments"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "attachments_upload_status_unreferenced_at_idx" ON "attachments"("upload_status", "unreferenced_at");

-- CreateIndex
CREATE INDEX "processed_mutations_created_at_idx" ON "processed_mutations"("created_at");

-- CreateIndex
CREATE INDEX "sync_conflicts_user_id_resolved_at_idx" ON "sync_conflicts"("user_id", "resolved_at");

-- CreateIndex
CREATE INDEX "audit_logs_entity_type_entity_id_idx" ON "audit_logs"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "audit_logs_at_idx" ON "audit_logs"("at");

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "po_lines" ADD CONSTRAINT "po_lines_po_id_fkey" FOREIGN KEY ("po_id") REFERENCES "purchase_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Business constraints (not expressible in Prisma schema)
ALTER TABLE "inspections" ADD CONSTRAINT "inspections_status_chk" CHECK ("status" IN ('pending','draft','submitted','approved','rejected'));
ALTER TABLE "inspections" ADD CONSTRAINT "inspections_type_chk" CHECK ("type" IN ('WW','PLY','DIR','PIG','FIN','LCR','UVC','PHL'));
ALTER TABLE "inspections" ADD CONSTRAINT "inspections_po_fk" FOREIGN KEY ("po_id") REFERENCES "purchase_orders"("id") ON DELETE RESTRICT;
ALTER TABLE "inspections" ADD CONSTRAINT "inspections_assignee_fk" FOREIGN KEY ("assigned_to") REFERENCES "users"("id") ON DELETE RESTRICT;
ALTER TABLE "ncrs" ADD CONSTRAINT "ncrs_status_chk" CHECK ("status" IN ('open','in-progress','closed'));
ALTER TABLE "ncrs" ADD CONSTRAINT "ncrs_severity_chk" CHECK ("severity" IS NULL OR "severity" IN ('critical','major','minor'));
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_to_fk" FOREIGN KEY ("to_user") REFERENCES "users"("id") ON DELETE CASCADE;
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_status_chk" CHECK ("upload_status" IN ('pending','uploaded','deleted'));
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_size_chk" CHECK ("size_bytes" IS NULL OR "size_bytes" >= 0);
ALTER TABLE "po_lines" ADD CONSTRAINT "po_lines_qty_chk" CHECK ("qty" >= 0);
