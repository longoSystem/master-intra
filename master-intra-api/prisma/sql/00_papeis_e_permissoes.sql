-- =============================================================================
-- MasterIntra — Papéis, privilégios e extensões (executado UMA vez pelo DBA)
--
-- Idempotente. Execute com psql, conectado ao banco da aplicação, com um usuário
-- administrador (DBA). As senhas NUNCA ficam neste arquivo: são passadas por -v.
--
--   psql "host=<host> port=<porta> dbname=<banco> user=<dba>" \
--        -v senha_migration="<senha-forte-1>" \
--        -v senha_runtime="<senha-forte-2>" \
--        -f master-intra-api/prisma/sql/00_papeis_e_permissoes.sql
--
-- Depois, preencha no .env da raiz (nunca versionado):
--   DATABASE_MIGRATION_URL = conexão com master_intra_migrator (DDL / migrations / seeds)
--   DATABASE_URL           = conexão com master_intra_app      (runtime / DML com RLS)
--
-- Papéis:
--   master_intra_migrator  dono do schema public; executa DDL (prisma migrate deploy).
--   master_intra_app       runtime; apenas DML. Sem TRUNCATE/REFERENCES/TRIGGER.
-- Ambos: LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB (RLS sempre aplicada;
-- as tabelas multiempresa usam FORCE ROW LEVEL SECURITY, inclusive para o dono).
-- =============================================================================

\set ON_ERROR_STOP on

\if :{?senha_migration}
\else
  \echo 'Informe -v senha_migration=...'
  \quit
\endif

\if :{?senha_runtime}
\else
  \echo 'Informe -v senha_runtime=...'
  \quit
\endif

-- -----------------------------------------------------------------------------
-- 1. Papéis (cria se não existir; reaplica atributos e senha se já existir)
-- -----------------------------------------------------------------------------
SELECT format('CREATE ROLE %I', 'master_intra_migrator')
 WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'master_intra_migrator')
\gexec

SELECT format('CREATE ROLE %I', 'master_intra_app')
 WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'master_intra_app')
\gexec

ALTER ROLE master_intra_migrator
  LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB NOINHERIT
  PASSWORD :'senha_migration';

ALTER ROLE master_intra_app
  LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB NOINHERIT
  PASSWORD :'senha_runtime';

-- -----------------------------------------------------------------------------
-- 2. Banco e schema
-- -----------------------------------------------------------------------------
SELECT format('REVOKE ALL ON DATABASE %I FROM PUBLIC', current_database())
\gexec
SELECT format('GRANT CONNECT, TEMPORARY ON DATABASE %I TO master_intra_migrator', current_database())
\gexec
SELECT format('GRANT CONNECT ON DATABASE %I TO master_intra_app', current_database())
\gexec

REVOKE CREATE ON SCHEMA public FROM PUBLIC;
ALTER SCHEMA public OWNER TO master_intra_migrator;
GRANT USAGE ON SCHEMA public TO master_intra_app;

-- -----------------------------------------------------------------------------
-- 3. Privilégios padrão: tudo que o migrator criar fica disponível ao runtime
--    apenas para DML (as migrations ainda restringem catálogos e trilhas imutáveis).
-- -----------------------------------------------------------------------------
ALTER DEFAULT PRIVILEGES FOR ROLE master_intra_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO master_intra_app;

ALTER DEFAULT PRIVILEGES FOR ROLE master_intra_migrator IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO master_intra_app;

ALTER DEFAULT PRIVILEGES FOR ROLE master_intra_migrator IN SCHEMA public
  GRANT EXECUTE ON FUNCTIONS TO master_intra_app;

-- -----------------------------------------------------------------------------
-- 4. Extensões (no PostgreSQL 12 exigem o DBA; as migrations só verificam)
-- -----------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public;
CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA public;
CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA public;

-- -----------------------------------------------------------------------------
-- 5. Conferência (sem exibir senhas)
-- -----------------------------------------------------------------------------
SELECT rolname, rolcanlogin, rolsuper, rolbypassrls, rolcreaterole, rolcreatedb
  FROM pg_roles
 WHERE rolname IN ('master_intra_migrator', 'master_intra_app')
 ORDER BY rolname;

SELECT extname, extversion
  FROM pg_extension
 WHERE extname IN ('pgcrypto', 'pg_trgm', 'unaccent', 'btree_gist')
 ORDER BY extname;
