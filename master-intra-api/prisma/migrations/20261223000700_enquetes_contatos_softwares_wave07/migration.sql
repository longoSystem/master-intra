-- =============================================================================
-- Wave 07 — Enquetes e Quiz, Contatos e Softwares (aditiva, sem DROP)
--  * enquete_perguntas: enquete = 1 pergunta; quiz = várias (RF-ENQ-01/09)
--  * enquete_opcoes.pergunta_id e enquetes.publicacao_id (RF-ENQ-08, linha do tempo)
--  * contatos_externos: tipo, celular, endereço e dados complementares com finalidade (RN-CTT-03)
--  * softwares: critérios de visibilidade (RN-GER-02) e saúde do link (RF-SOF-08)
-- Anonimato (LAC-12/CA-05): enquete_participacoes segue separada de enquete_votos
-- (uuid aleatório, sem data/sequência; trg_enquete_votos_anonimato da 000200).
-- =============================================================================

-- 1. Enums
CREATE TYPE "tipo_contato_externo" AS ENUM ('CLIENTE', 'FORNECEDOR', 'OUTROS');

-- 2. Enquetes / Quiz
CREATE TABLE "enquete_perguntas" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "enquete_id" INTEGER NOT NULL,
    "texto" VARCHAR(500) NOT NULL,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_enquete_perguntas" PRIMARY KEY ("id")
);
ALTER SEQUENCE "enquete_perguntas_id_seq" RENAME TO "seq_enquete_perguntas_id";
CREATE UNIQUE INDEX "uq_enquete_perguntas_empresa_id_id" ON "enquete_perguntas"("empresa_id", "id");
CREATE INDEX "idx_enquete_perguntas_empresa_id_enquete_id" ON "enquete_perguntas"("empresa_id", "enquete_id");
ALTER TABLE "enquete_perguntas" ADD CONSTRAINT "fk_enquete_perguntas_empresas"
  FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "enquete_perguntas" ADD CONSTRAINT "fk_enquete_perguntas_enquetes"
  FOREIGN KEY ("empresa_id", "enquete_id") REFERENCES "enquetes"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

ALTER TABLE "enquete_opcoes" ADD COLUMN "pergunta_id" INTEGER;
CREATE INDEX "idx_enquete_opcoes_empresa_id_pergunta_id" ON "enquete_opcoes"("empresa_id", "pergunta_id");
ALTER TABLE "enquete_opcoes" ADD CONSTRAINT "fk_enquete_opcoes_enquete_perguntas"
  FOREIGN KEY ("empresa_id", "pergunta_id") REFERENCES "enquete_perguntas"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

ALTER TABLE "enquetes" ADD COLUMN "publicacao_id" INTEGER;
CREATE INDEX "idx_enquetes_empresa_id_publicacao_id" ON "enquetes"("empresa_id", "publicacao_id");

-- 3. Agenda de contatos externos
ALTER TABLE "contatos_externos" ADD COLUMN "tipo" "tipo_contato_externo" NOT NULL DEFAULT 'OUTROS';
ALTER TABLE "contatos_externos" ADD COLUMN "celular" VARCHAR(20);
ALTER TABLE "contatos_externos" ADD COLUMN "endereco" VARCHAR(300);
ALTER TABLE "contatos_externos" ADD COLUMN "cidade" VARCHAR(120);
ALTER TABLE "contatos_externos" ADD COLUMN "estado" VARCHAR(2);
ALTER TABLE "contatos_externos" ADD COLUMN "dados_complementares" JSONB;
ALTER TABLE "contatos_externos" ADD COLUMN "finalidade_complementares" VARCHAR(300);
ALTER TABLE "contatos_externos" ADD CONSTRAINT "ck_contatos_externos_finalidade_complementares"
  CHECK ("dados_complementares" IS NULL OR "finalidade_complementares" IS NOT NULL);

-- 4. Softwares
ALTER TABLE "softwares" ADD COLUMN "criterios_visibilidade" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "softwares" ADD COLUMN "link_ok" BOOLEAN;
ALTER TABLE "softwares" ADD COLUMN "link_status" INTEGER;
ALTER TABLE "softwares" ADD COLUMN "link_verificado_em" TIMESTAMPTZ(6);

-- 5. Multiempresa: tenant imutável + RLS ENABLE/FORCE + isolamento (padrão da 000200)
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['enquete_perguntas'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OF empresa_id ON %I FOR EACH ROW EXECUTE FUNCTION fn_impedir_troca_empresa()',
      'trg_' || t || '_empresa_imutavel', t);
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON %I FOR ALL USING (empresa_id = fn_empresa_atual()) WITH CHECK (empresa_id = fn_empresa_atual())',
      'pol_' || t || '_isolamento_empresa', t);
  END LOOP;
END
$$;

-- 6. Privilégios do runtime (somente se o papel existir)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'master_intra_app') THEN
    RAISE NOTICE 'Papel master_intra_app inexistente: privilégios da wave 07 não aplicados.';
    RETURN;
  END IF;
  GRANT SELECT, INSERT, UPDATE, DELETE ON "enquete_perguntas" TO master_intra_app;
  GRANT USAGE, SELECT ON SEQUENCE "seq_enquete_perguntas_id" TO master_intra_app;
END
$$;
