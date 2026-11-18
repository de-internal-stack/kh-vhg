-- VHG QC — least-privilege database roles (VULN-05). Idempotent: run after EVERY migration.
-- Run as the database owner/superuser (POSTGRES_USER, default "vhgqc"):
--   psql -v ON_ERROR_STOP=1 -v app_password="$APP_DB_PASSWORD" -d vhgqc -f roles.sql
--
--   vhgqc            superuser / owner — migrations, backup, restore. Never used by the running API.
--   vhgqc_app        LOGIN — the API: DML on business tables; audit_logs is INSERT/SELECT only.
--   vhgqc_readonly   NOLOGIN group — reporting / BI. Grant it to individual login roles.
--   vhgqc_etl        NOLOGIN group — integrations that load POs (purchase_orders, po_lines, webhook_events).

\if :{?app_password}
\else
  \echo 'ERROR: pass -v app_password=...'
  \quit 1
\endif

SELECT format('CREATE ROLE vhgqc_app LOGIN PASSWORD %L', :'app_password')
 WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'vhgqc_app') \gexec
SELECT format('ALTER ROLE vhgqc_app WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD %L', :'app_password') \gexec
SELECT 'CREATE ROLE vhgqc_readonly NOLOGIN' WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'vhgqc_readonly') \gexec
SELECT 'CREATE ROLE vhgqc_etl NOLOGIN'      WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'vhgqc_etl') \gexec

-- Nobody may create objects in public except the owner.
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
SELECT format('REVOKE ALL ON DATABASE %I FROM PUBLIC', current_database()) \gexec
SELECT format('GRANT CONNECT ON DATABASE %I TO vhgqc_app, vhgqc_readonly, vhgqc_etl', current_database()) \gexec
GRANT USAGE ON SCHEMA public TO vhgqc_app, vhgqc_readonly, vhgqc_etl;

-- App: DML on every table (current ones; re-run after each migration for new ones).
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO vhgqc_app;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO vhgqc_app;
-- Audit trail is append-only for the app; migration history is not its business.
REVOKE UPDATE, DELETE, TRUNCATE ON audit_logs FROM vhgqc_app;
REVOKE ALL ON _prisma_migrations FROM vhgqc_app, vhgqc_readonly, vhgqc_etl;

-- Read-only reporting (no credentials/sessions).
GRANT SELECT ON ALL TABLES IN SCHEMA public TO vhgqc_readonly;
REVOKE ALL ON sessions, _prisma_migrations FROM vhgqc_readonly;
REVOKE SELECT ON users FROM vhgqc_readonly;
GRANT SELECT (id, username, name, role, initials, color, org, active, created_at) ON users TO vhgqc_readonly;

-- ETL: PO data only.
GRANT SELECT, INSERT, UPDATE ON purchase_orders, webhook_events TO vhgqc_etl;
GRANT SELECT, INSERT, UPDATE, DELETE ON po_lines TO vhgqc_etl;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO vhgqc_etl;
