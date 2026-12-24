-- =============================================================================
-- Wave 03 — Estrutura organizacional (aditiva, sem DROP)
--  * cargos: descrição detalhada (responsabilidades/requisitos) — RF-EST
--  * departamentos: responsável — RF-EST
--  * usuario_movimentacoes: histórico com data de vigência (RN-EST-02)
-- =============================================================================

-- 1. Cargos
ALTER TABLE "cargos" ADD COLUMN "responsabilidades" TEXT;
ALTER TABLE "cargos" ADD COLUMN "requisitos" TEXT;

-- 2. Departamentos: responsável (FK composta, mesmo tenant)
ALTER TABLE "departamentos" ADD COLUMN "responsavel_id" INTEGER;
ALTER TABLE "departamentos"
  ADD CONSTRAINT "fk_departamentos_usuarios_responsavel_id"
  FOREIGN KEY ("empresa_id", "responsavel_id") REFERENCES "usuarios"("empresa_id", "id")
  ON DELETE RESTRICT ON UPDATE RESTRICT;
CREATE INDEX "idx_departamentos_empresa_id_responsavel_id" ON "departamentos"("empresa_id", "responsavel_id");

-- 3. Histórico de movimentações (cargo/departamento/unidade/superior)
CREATE TABLE "usuario_movimentacoes" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "cargo_id" INTEGER,
    "departamento_id" INTEGER,
    "unidade_id" INTEGER,
    "superior_id" INTEGER,
    "vigente_desde" DATE NOT NULL,
    "vigente_ate" DATE,
    "registrado_por_id" INTEGER,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_usuario_movimentacoes" PRIMARY KEY ("id"),
    CONSTRAINT "ck_usuario_movimentacoes_vigencia" CHECK ("vigente_ate" IS NULL OR "vigente_ate" >= "vigente_desde")
);

ALTER SEQUENCE "usuario_movimentacoes_id_seq" RENAME TO "seq_usuario_movimentacoes_id";

CREATE UNIQUE INDEX "uq_usuario_movimentacoes_empresa_id_id" ON "usuario_movimentacoes"("empresa_id", "id");
CREATE INDEX "idx_usuario_movimentacoes_empresa_id_usuario_id" ON "usuario_movimentacoes"("empresa_id", "usuario_id");

ALTER TABLE "usuario_movimentacoes" ADD CONSTRAINT "fk_usuario_movimentacoes_empresas"
  FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "usuario_movimentacoes" ADD CONSTRAINT "fk_usuario_movimentacoes_usuarios"
  FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE "usuario_movimentacoes" ADD CONSTRAINT "fk_usuario_movimentacoes_cargos"
  FOREIGN KEY ("empresa_id", "cargo_id") REFERENCES "cargos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "usuario_movimentacoes" ADD CONSTRAINT "fk_usuario_movimentacoes_departamentos"
  FOREIGN KEY ("empresa_id", "departamento_id") REFERENCES "departamentos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "usuario_movimentacoes" ADD CONSTRAINT "fk_usuario_movimentacoes_unidades"
  FOREIGN KEY ("empresa_id", "unidade_id") REFERENCES "unidades"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "usuario_movimentacoes" ADD CONSTRAINT "fk_usuario_movimentacoes_usuarios_superior_id"
  FOREIGN KEY ("empresa_id", "superior_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "usuario_movimentacoes" ADD CONSTRAINT "fk_usuario_movimentacoes_usuarios_registrado_por_id"
  FOREIGN KEY ("empresa_id", "registrado_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- 4. Multiempresa: tenant imutável + RLS ENABLE/FORCE + isolamento (mesmo padrão da 000200)
CREATE TRIGGER "trg_usuario_movimentacoes_empresa_imutavel"
  BEFORE UPDATE OF empresa_id ON "usuario_movimentacoes"
  FOR EACH ROW EXECUTE FUNCTION fn_impedir_troca_empresa();
ALTER TABLE "usuario_movimentacoes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "usuario_movimentacoes" FORCE ROW LEVEL SECURITY;
CREATE POLICY "pol_usuario_movimentacoes_isolamento_empresa" ON "usuario_movimentacoes"
  FOR ALL USING (empresa_id = fn_empresa_atual()) WITH CHECK (empresa_id = fn_empresa_atual());

-- 5. Privilégios do runtime (somente se o papel existir)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'master_intra_app') THEN
    RAISE NOTICE 'Papel master_intra_app inexistente: privilégios da wave 03 não aplicados.';
    RETURN;
  END IF;
  GRANT SELECT, INSERT, UPDATE, DELETE ON "usuario_movimentacoes" TO master_intra_app;
  GRANT USAGE, SELECT ON SEQUENCE "seq_usuario_movimentacoes_id" TO master_intra_app;
END
$$;
