-- =============================================================================
-- Wave 05 — Comunicação oficial (aditiva, sem DROP de tabelas/colunas)
--  * comunicados: agendamento, seleção de destinatários (expandida no envio), respostas
--    rápidas, bloqueio de comentários, "concluir só com comentário", correção vinculada,
--    lembretes 3d/1d e cancelamento (RF-COM-01..20, RN-COM-01..06, decisão 13.6)
--  * comunicado_posicionamentos: tipo (LIDO/RESPOSTA_RAPIDA/COMENTARIO) e fora do prazo
--  * categorias.exige_aprovacao (aprovação de notícias por categoria — RF-NTC)
--  * noticias_detalhe: idioma, aprovação, texto alternativo e data de edição
--  * noticia_versoes (RN-NTC-01), noticia_avaliacoes ("foi útil?"), empresa_institucional
-- =============================================================================

-- 1. Enums
ALTER TYPE "status_comunicado" ADD VALUE IF NOT EXISTS 'CANCELADO';
ALTER TYPE "tipo_evento_comunicado" ADD VALUE IF NOT EXISTS 'CANCELADO';
ALTER TYPE "secao_institucional" ADD VALUE IF NOT EXISTS 'POLITICAS';
ALTER TYPE "secao_institucional" ADD VALUE IF NOT EXISTS 'DOCUMENTOS';
CREATE TYPE "tipo_posicionamento_comunicado" AS ENUM ('LIDO', 'RESPOSTA_RAPIDA', 'COMENTARIO');

-- 2. Comunicados
ALTER TABLE "comunicados" ALTER COLUMN "assunto" TYPE VARCHAR(500);
ALTER TABLE "comunicados" ADD COLUMN "agendado_para" TIMESTAMPTZ(6);
ALTER TABLE "comunicados" ADD COLUMN "selecao_destinatarios" JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE "comunicados" ADD COLUMN "bloquear_comentarios" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "comunicados" ADD COLUMN "concluir_so_com_comentario" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "comunicados" ADD COLUMN "respostas_rapidas" VARCHAR(40)[] NOT NULL DEFAULT ARRAY[]::VARCHAR(40)[];
ALTER TABLE "comunicados" ADD COLUMN "comunicado_origem_id" INTEGER;
ALTER TABLE "comunicados" ADD COLUMN "lembrete_3d_em" TIMESTAMPTZ(6);
ALTER TABLE "comunicados" ADD COLUMN "lembrete_1d_em" TIMESTAMPTZ(6);
ALTER TABLE "comunicados" ADD COLUMN "cancelado_em" TIMESTAMPTZ(6);
ALTER TABLE "comunicados" ADD CONSTRAINT "ck_comunicados_selecao_objeto" CHECK (jsonb_typeof("selecao_destinatarios") = 'object');
ALTER TABLE "comunicados" ADD CONSTRAINT "ck_comunicados_respostas_rapidas" CHECK (cardinality("respostas_rapidas") <= 5);
ALTER TABLE "comunicados" ADD CONSTRAINT "ck_comunicados_comentario_exigido" CHECK (NOT ("concluir_so_com_comentario" AND "bloquear_comentarios"));
ALTER TABLE "comunicados" ADD CONSTRAINT "fk_comunicados_comunicados_origem"
  FOREIGN KEY ("empresa_id", "comunicado_origem_id") REFERENCES "comunicados"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;
CREATE INDEX "idx_comunicados_empresa_id_comunicado_origem_id" ON "comunicados"("empresa_id", "comunicado_origem_id");

ALTER TABLE "comunicado_posicionamentos" ADD COLUMN "tipo" "tipo_posicionamento_comunicado" NOT NULL DEFAULT 'COMENTARIO';
ALTER TABLE "comunicado_posicionamentos" ADD COLUMN "resposta_rapida" VARCHAR(40);
ALTER TABLE "comunicado_posicionamentos" ADD COLUMN "fora_do_prazo" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "comunicado_posicionamentos" ALTER COLUMN "texto" DROP NOT NULL;
ALTER TABLE "comunicado_posicionamentos" ADD CONSTRAINT "ck_comunicado_posicionamentos_conteudo" CHECK (
  ("tipo" <> 'COMENTARIO' OR "texto" IS NOT NULL) AND ("tipo" <> 'RESPOSTA_RAPIDA' OR "resposta_rapida" IS NOT NULL)
);

-- 3. Categorias e notícias
ALTER TABLE "categorias" ADD COLUMN "exige_aprovacao" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "noticias_detalhe" ADD COLUMN "idioma" VARCHAR(10) NOT NULL DEFAULT 'pt-BR';
ALTER TABLE "noticias_detalhe" ADD COLUMN "aprovacao_pendente" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "noticias_detalhe" ADD COLUMN "aprovado_por_id" INTEGER;
ALTER TABLE "noticias_detalhe" ADD COLUMN "aprovado_em" TIMESTAMPTZ(6);
ALTER TABLE "noticias_detalhe" ADD COLUMN "imagem_alt" VARCHAR(200);
ALTER TABLE "noticias_detalhe" ADD COLUMN "editado_em" TIMESTAMPTZ(6);
ALTER TABLE "noticias_detalhe" ADD CONSTRAINT "fk_noticias_detalhe_usuarios_aprovado_por_id"
  FOREIGN KEY ("empresa_id", "aprovado_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;
CREATE INDEX "idx_noticias_detalhe_empresa_id_idioma" ON "noticias_detalhe"("empresa_id", "idioma");

CREATE TABLE "noticia_versoes" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "conteudo_id" INTEGER NOT NULL,
    "titulo" VARCHAR(200) NOT NULL,
    "resumo" VARCHAR(500),
    "corpo_html" TEXT NOT NULL,
    "autor_id" INTEGER NOT NULL,
    "versionado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_noticia_versoes" PRIMARY KEY ("id")
);
ALTER SEQUENCE "noticia_versoes_id_seq" RENAME TO "seq_noticia_versoes_id";
CREATE UNIQUE INDEX "uq_noticia_versoes_empresa_id_id" ON "noticia_versoes"("empresa_id", "id");
CREATE INDEX "idx_noticia_versoes_empresa_id_conteudo_id_versionado_em" ON "noticia_versoes"("empresa_id", "conteudo_id", "versionado_em");
ALTER TABLE "noticia_versoes" ADD CONSTRAINT "fk_noticia_versoes_empresas"
  FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "noticia_versoes" ADD CONSTRAINT "fk_noticia_versoes_conteudos"
  FOREIGN KEY ("empresa_id", "conteudo_id") REFERENCES "conteudos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE "noticia_versoes" ADD CONSTRAINT "fk_noticia_versoes_usuarios"
  FOREIGN KEY ("empresa_id", "autor_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE TABLE "noticia_avaliacoes" (
    "empresa_id" INTEGER NOT NULL,
    "conteudo_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "util" BOOLEAN NOT NULL,
    "avaliado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_noticia_avaliacoes" PRIMARY KEY ("empresa_id", "conteudo_id", "usuario_id")
);
ALTER TABLE "noticia_avaliacoes" ADD CONSTRAINT "fk_noticia_avaliacoes_empresas"
  FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "noticia_avaliacoes" ADD CONSTRAINT "fk_noticia_avaliacoes_conteudos"
  FOREIGN KEY ("empresa_id", "conteudo_id") REFERENCES "conteudos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE "noticia_avaliacoes" ADD CONSTRAINT "fk_noticia_avaliacoes_usuarios"
  FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- 4. Institucional (um registro por empresa)
CREATE TABLE "empresa_institucional" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "razao_social" VARCHAR(200) NOT NULL,
    "nome_fantasia" VARCHAR(150),
    "cnpj" CHAR(14),
    "ramo_atividade" VARCHAR(150),
    "data_fundacao" DATE,
    "endereco" VARCHAR(300),
    "site_url" VARCHAR(500),
    "capa_chave" VARCHAR(255),
    "logotipo_chave" VARCHAR(255),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_empresa_institucional" PRIMARY KEY ("id"),
    CONSTRAINT "ck_empresa_institucional_cnpj" CHECK ("cnpj" IS NULL OR "cnpj" ~ '^[0-9]{14}$')
);
ALTER SEQUENCE "empresa_institucional_id_seq" RENAME TO "seq_empresa_institucional_id";
CREATE UNIQUE INDEX "uq_empresa_institucional_empresa_id_id" ON "empresa_institucional"("empresa_id", "id");
CREATE UNIQUE INDEX "uq_empresa_institucional_empresa_id" ON "empresa_institucional"("empresa_id");
ALTER TABLE "empresa_institucional" ADD CONSTRAINT "fk_empresa_institucional_empresas"
  FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- 5. Multiempresa: tenant imutável + RLS ENABLE/FORCE + isolamento (padrão da 000200)
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['noticia_versoes', 'noticia_avaliacoes', 'empresa_institucional'] LOOP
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
    RAISE NOTICE 'Papel master_intra_app inexistente: privilégios da wave 05 não aplicados.';
    RETURN;
  END IF;
  GRANT SELECT, INSERT, UPDATE, DELETE ON "noticia_avaliacoes", "empresa_institucional" TO master_intra_app;
  -- Versões de notícia são append-only (histórico).
  GRANT SELECT, INSERT ON "noticia_versoes" TO master_intra_app;
  GRANT USAGE, SELECT ON SEQUENCE "seq_noticia_versoes_id", "seq_empresa_institucional_id" TO master_intra_app;
END
$$;
