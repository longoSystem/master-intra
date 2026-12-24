-- =============================================================================
-- Wave 04 — Serviços comuns, notificações, LGPD e administração (aditiva, sem DROP)
--  * notificacoes: texto, agrupamento de repetidas (RF-NOT-08), atualizado_em
--  * canal_notificacao: RESUMO_DIARIO (RF-NOT-09)
--  * modulos_configuracao.grupo (menu agrupado — RF-ADM-02)
--  * bases_legais.modulo (operações de tratamento por módulo — RF-LGP-02)
--  * parametros_empresa (configurações administrativas JSONB validadas por Zod)
-- =============================================================================

-- 1. Enums
ALTER TYPE "canal_notificacao" ADD VALUE IF NOT EXISTS 'RESUMO_DIARIO';
CREATE TYPE "chave_parametro" AS ENUM (
  'SEGURANCA', 'SERVIDOR_EMAIL', 'MODELOS_MENSAGEM', 'FERIADOS',
  'AVISOS_OBRIGATORIOS', 'PRAZOS_GUARDA', 'IMAGENS_IDENTIDADE'
);

-- 2. Notificações
ALTER TABLE "notificacoes" ADD COLUMN "texto" VARCHAR(500);
ALTER TABLE "notificacoes" ADD COLUMN "chave_agrupamento" VARCHAR(120);
ALTER TABLE "notificacoes" ADD COLUMN "quantidade" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "notificacoes" ADD COLUMN "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "notificacoes" ADD CONSTRAINT "ck_notificacoes_quantidade" CHECK ("quantidade" >= 1);
-- Uma notificação não lida por chave de agrupamento (SQL-only: índice parcial).
CREATE UNIQUE INDEX "uq_notificacoes_agrupamento_pendente"
  ON "notificacoes"("empresa_id", "usuario_id", "chave_agrupamento")
  WHERE "lida_em" IS NULL AND "chave_agrupamento" IS NOT NULL;
-- Expurgo de 12 meses (RF-NOT-10).
CREATE INDEX "idx_notificacoes_empresa_id_criado_em" ON "notificacoes"("empresa_id", "criado_em");

-- 3. Menu e operações de tratamento
ALTER TABLE "modulos_configuracao" ADD COLUMN "grupo" VARCHAR(60);
ALTER TABLE "bases_legais" ADD COLUMN "modulo" "codigo_modulo";

-- 4. Parâmetros por empresa
CREATE TABLE "parametros_empresa" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "chave" "chave_parametro" NOT NULL,
    "valor" JSONB NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_parametros_empresa" PRIMARY KEY ("id"),
    CONSTRAINT "ck_parametros_empresa_valor_objeto" CHECK (jsonb_typeof("valor") = 'object')
);

ALTER SEQUENCE "parametros_empresa_id_seq" RENAME TO "seq_parametros_empresa_id";

CREATE UNIQUE INDEX "uq_parametros_empresa_empresa_id_id" ON "parametros_empresa"("empresa_id", "id");
CREATE UNIQUE INDEX "uq_parametros_empresa_empresa_id_chave" ON "parametros_empresa"("empresa_id", "chave");

ALTER TABLE "parametros_empresa" ADD CONSTRAINT "fk_parametros_empresa_empresas"
  FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- 5. Multiempresa: tenant imutável + RLS ENABLE/FORCE + isolamento (padrão da 000200)
CREATE TRIGGER "trg_parametros_empresa_empresa_imutavel"
  BEFORE UPDATE OF empresa_id ON "parametros_empresa"
  FOR EACH ROW EXECUTE FUNCTION fn_impedir_troca_empresa();
ALTER TABLE "parametros_empresa" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "parametros_empresa" FORCE ROW LEVEL SECURITY;
CREATE POLICY "pol_parametros_empresa_isolamento_empresa" ON "parametros_empresa"
  FOR ALL USING (empresa_id = fn_empresa_atual()) WITH CHECK (empresa_id = fn_empresa_atual());

-- 6. Privilégios do runtime (somente se o papel existir)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'master_intra_app') THEN
    RAISE NOTICE 'Papel master_intra_app inexistente: privilégios da wave 04 não aplicados.';
    RETURN;
  END IF;
  GRANT SELECT, INSERT, UPDATE, DELETE ON "parametros_empresa" TO master_intra_app;
  GRANT USAGE, SELECT ON SEQUENCE "seq_parametros_empresa_id" TO master_intra_app;
END
$$;
