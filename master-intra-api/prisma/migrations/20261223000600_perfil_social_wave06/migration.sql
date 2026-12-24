-- =============================================================================
-- Wave 06 — Perfil, Página Inicial, Linha do Tempo e Aniversariantes (aditiva, sem DROP)
--  * perfil_dados_pessoais: dados_pessoais/contato complementares (RF-PER-02/03, RN-PER-03)
--  * publicacoes_sociais: mural de colega, "editado", fixação, moderação e cards
--    automáticos idempotentes (RF-SOC-06..12, RN-SOC-01..03, RF-ANI-06)
--  * denuncias_publicacao: uma denúncia por pessoa e publicação (RF-SOC-10)
--  * chave_parametro: PAINEIS_INICIO, LINKS_APLICATIVO, MODERACAO_SOCIAL (RF-INI-07/12)
-- Ficha médica: sem mudanças — RLS da 000200 (titular ou concessão válida; zero break-glass).
-- =============================================================================

-- 1. Enums
ALTER TYPE "chave_parametro" ADD VALUE IF NOT EXISTS 'PAINEIS_INICIO';
ALTER TYPE "chave_parametro" ADD VALUE IF NOT EXISTS 'LINKS_APLICATIVO';
ALTER TYPE "chave_parametro" ADD VALUE IF NOT EXISTS 'MODERACAO_SOCIAL';
CREATE TYPE "moderacao_publicacao" AS ENUM ('VISIVEL', 'OCULTA', 'REMOVIDA');
CREATE TYPE "origem_publicacao_automatica" AS ENUM ('ANIVERSARIO', 'TEMPO_CASA', 'NOVO_COLABORADOR');

-- 2. Perfil
ALTER TABLE "perfil_dados_pessoais" ADD COLUMN "dados_pessoais" JSONB;
ALTER TABLE "perfil_dados_pessoais" ADD COLUMN "contato" JSONB;

-- 3. Linha do tempo
ALTER TABLE "publicacoes_sociais" ADD COLUMN "alvo_usuario_id" INTEGER;
ALTER TABLE "publicacoes_sociais" ADD COLUMN "editado_em" TIMESTAMPTZ(6);
ALTER TABLE "publicacoes_sociais" ADD COLUMN "fixado_ate" TIMESTAMPTZ(6);
ALTER TABLE "publicacoes_sociais" ADD COLUMN "moderacao" "moderacao_publicacao" NOT NULL DEFAULT 'VISIVEL';
ALTER TABLE "publicacoes_sociais" ADD COLUMN "motivo_moderacao" VARCHAR(500);
ALTER TABLE "publicacoes_sociais" ADD COLUMN "origem_automatica" "origem_publicacao_automatica";
ALTER TABLE "publicacoes_sociais" ADD COLUMN "chave_automatica" VARCHAR(100);
ALTER TABLE "publicacoes_sociais" ADD CONSTRAINT "fk_publicacoes_sociais_usuarios_alvo"
  FOREIGN KEY ("empresa_id", "alvo_usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;
CREATE UNIQUE INDEX "uq_publicacoes_sociais_empresa_id_chave_automatica" ON "publicacoes_sociais"("empresa_id", "chave_automatica");
CREATE INDEX "idx_publicacoes_sociais_empresa_id_alvo_usuario_id" ON "publicacoes_sociais"("empresa_id", "alvo_usuario_id");

-- 4. Denúncias
CREATE TABLE "denuncias_publicacao" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "publicacao_id" INTEGER NOT NULL,
    "denunciante_id" INTEGER NOT NULL,
    "motivo" VARCHAR(500) NOT NULL,
    "analisada_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_denuncias_publicacao" PRIMARY KEY ("id")
);
ALTER SEQUENCE "denuncias_publicacao_id_seq" RENAME TO "seq_denuncias_publicacao_id";
CREATE UNIQUE INDEX "uq_denuncias_publicacao_empresa_id_id" ON "denuncias_publicacao"("empresa_id", "id");
CREATE UNIQUE INDEX "uq_denuncias_publicacao_empresa_id_publicacao_id_denunciante_id"
  ON "denuncias_publicacao"("empresa_id", "publicacao_id", "denunciante_id");
ALTER TABLE "denuncias_publicacao" ADD CONSTRAINT "fk_denuncias_publicacao_empresas"
  FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "denuncias_publicacao" ADD CONSTRAINT "fk_denuncias_publicacao_publicacoes_sociais"
  FOREIGN KEY ("empresa_id", "publicacao_id") REFERENCES "publicacoes_sociais"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE "denuncias_publicacao" ADD CONSTRAINT "fk_denuncias_publicacao_usuarios"
  FOREIGN KEY ("empresa_id", "denunciante_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- 5. Multiempresa: tenant imutável + RLS ENABLE/FORCE + isolamento (padrão da 000200)
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['denuncias_publicacao'] LOOP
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
    RAISE NOTICE 'Papel master_intra_app inexistente: privilégios da wave 06 não aplicados.';
    RETURN;
  END IF;
  GRANT SELECT, INSERT, UPDATE ON "denuncias_publicacao" TO master_intra_app;
  GRANT USAGE, SELECT ON SEQUENCE "seq_denuncias_publicacao_id" TO master_intra_app;
END
$$;
