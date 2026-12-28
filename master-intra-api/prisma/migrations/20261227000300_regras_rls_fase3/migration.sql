-- =============================================================================
-- Fase 3 / Wave 01 — objetos só-SQL: sequences LAC-15, CHECKs, índices parciais,
-- FTS de mensagens, trigger RN-AUD-01, RLS multiempresa (LAC-03), RLS restritiva
-- de holerites (RN-HOL-01, CA-07) e chat (RN-CHT-01), e privilégios do runtime.
-- =============================================================================

-- 1. Sequences no padrão LAC-15 (seq_<tabela>_<coluna>)
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT s.relname AS sequencia, t.relname AS tabela, a.attname AS coluna
      FROM pg_class s
      JOIN pg_namespace n ON n.oid = s.relnamespace
      JOIN pg_depend d ON d.objid = s.oid AND d.deptype = 'a'
      JOIN pg_class t ON t.oid = d.refobjid
      JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = d.refobjsubid
     WHERE s.relkind = 'S'
       AND n.nspname = current_schema()
  LOOP
    IF r.sequencia <> 'seq_' || r.tabela || '_' || r.coluna THEN
      EXECUTE format('ALTER SEQUENCE %I RENAME TO %I', r.sequencia, 'seq_' || r.tabela || '_' || r.coluna);
    END IF;
  END LOOP;
END
$$;

-- 2. CHECKs
-- CHT
ALTER TABLE "reunioes_online" ADD CONSTRAINT "ck_reunioes_online_url_https" CHECK ("url_externa" ~* '^https://');
ALTER TABLE "reunioes_online" ADD CONSTRAINT "ck_reunioes_online_periodo" CHECK ("termino_em" IS NULL OR "termino_em" > "inicio_em");
-- CAN
ALTER TABLE "tv_itens" ADD CONSTRAINT "ck_tv_itens_duracao" CHECK ("duracao_segundos" > 0);
ALTER TABLE "tv_itens" ADD CONSTRAINT "ck_tv_itens_periodo" CHECK ("termino_em" IS NULL OR "inicio_em" IS NULL OR "termino_em" > "inicio_em");
-- ENG
ALTER TABLE "stories" ADD CONSTRAINT "ck_stories_expiracao" CHECK ("expira_em" > "criado_em");
ALTER TABLE "reconhecimentos" ADD CONSTRAINT "ck_reconhecimentos_sem_autorreconhecimento" CHECK ("remetente_id" <> "destinatario_id");
ALTER TABLE "classificados" ADD CONSTRAINT "ck_classificados_preco" CHECK ("preco_centavos" IS NULL OR "preco_centavos" >= 0);
ALTER TABLE "classificados" ADD CONSTRAINT "ck_classificados_expiracao" CHECK ("expira_em" > "criado_em");
-- HOL
ALTER TABLE "holerites" ADD CONSTRAINT "ck_holerites_versao" CHECK ("versao" > 0);
-- REC
ALTER TABLE "candidaturas" ADD CONSTRAINT "ck_candidaturas_candidato_ou_usuario" CHECK (num_nonnulls("candidato_id", "usuario_id") = 1);
ALTER TABLE "avaliacoes_candidato" ADD CONSTRAINT "ck_avaliacoes_candidato_nota" CHECK ("nota" IS NULL OR "nota" BETWEEN 0 AND 10);
-- HLP
ALTER TABLE "categorias_chamado" ADD CONSTRAINT "ck_categorias_chamado_sla" CHECK ("sla_resposta_minutos" > 0 AND "sla_solucao_minutos" > 0);
ALTER TABLE "chamados" ADD CONSTRAINT "ck_chamados_pausa" CHECK (("status" = 'AGUARDANDO_SOLICITANTE') = ("pausado_em" IS NOT NULL));
ALTER TABLE "chamados" ADD CONSTRAINT "ck_chamados_tempo_pausado" CHECK ("tempo_pausado_segundos" >= 0);
ALTER TABLE "chamado_avaliacoes" ADD CONSTRAINT "ck_chamado_avaliacoes_nota" CHECK ("nota" BETWEEN 1 AND 5);
-- BIB
ALTER TABLE "obras" ADD CONSTRAINT "ck_obras_digital_anexo" CHECK ("tipo" <> 'DIGITAL' OR "anexo_digital_id" IS NOT NULL);
ALTER TABLE "emprestimos" ADD CONSTRAINT "ck_emprestimos_renovacoes" CHECK ("renovacoes" >= 0 AND "renovacoes" <= 1);
ALTER TABLE "emprestimos" ADD CONSTRAINT "ck_emprestimos_prazo" CHECK ("prazo_em" > "retirado_em");
ALTER TABLE "reservas_obra" ADD CONSTRAINT "ck_reservas_obra_posicao" CHECK ("posicao_fila" > 0);
ALTER TABLE "obra_avaliacoes" ADD CONSTRAINT "ck_obra_avaliacoes_nota" CHECK ("nota" BETWEEN 1 AND 5);
-- AUD
ALTER TABLE "perguntas_checklist" ADD CONSTRAINT "ck_perguntas_checklist_peso" CHECK ("peso" > 0);
ALTER TABLE "auditorias" ADD CONSTRAINT "ck_auditorias_nota_final" CHECK ("nota_final" IS NULL OR ("nota_final" >= 0 AND "nota_final" <= 100));
ALTER TABLE "nao_conformidades" ADD CONSTRAINT "ck_nao_conformidades_verificador_diferente" CHECK ("verificador_id" IS NULL OR "verificador_id" <> "responsavel_id");
ALTER TABLE "nao_conformidades" ADD CONSTRAINT "ck_nao_conformidades_encerramento"
  CHECK ("status" <> 'ENCERRADA' OR ("verificador_id" IS NOT NULL AND "verificada_em" IS NOT NULL AND "eficaz" = true));
-- EXT
ALTER TABLE "compartilhamentos_externos" ADD CONSTRAINT "ck_compartilhamentos_externos_downloads"
  CHECK ("downloads" >= 0 AND ("max_downloads" IS NULL OR "max_downloads" > 0));

-- 3. Unicidades parciais (PG 12 sem NULLS NOT DISTINCT — LAC-05)
CREATE UNIQUE INDEX "uq_modulos_configuracao_empresa_codigo_geral"
  ON "modulos_configuracao" ("empresa_id", "codigo") WHERE "unidade_id" IS NULL;
CREATE UNIQUE INDEX "uq_modulos_configuracao_empresa_unidade_codigo"
  ON "modulos_configuracao" ("empresa_id", "unidade_id", "codigo") WHERE "unidade_id" IS NOT NULL;
CREATE UNIQUE INDEX "uq_conversa_participantes_ativa"
  ON "conversa_participantes" ("empresa_id", "conversa_id", "usuario_id") WHERE "saiu_em" IS NULL;
CREATE UNIQUE INDEX "uq_candidatos_empresa_email"
  ON "candidatos" ("empresa_id", lower("email")) WHERE "excluido_em" IS NULL;
CREATE UNIQUE INDEX "uq_grupos_atendimento_nome"
  ON "grupos_atendimento" ("empresa_id", lower("nome")) WHERE "excluido_em" IS NULL;
CREATE UNIQUE INDEX "uq_candidaturas_vaga_candidato"
  ON "candidaturas" ("empresa_id", "vaga_id", "candidato_id") WHERE "candidato_id" IS NOT NULL;
CREATE UNIQUE INDEX "uq_candidaturas_vaga_usuario"
  ON "candidaturas" ("empresa_id", "vaga_id", "usuario_id") WHERE "usuario_id" IS NOT NULL;

-- 4. Busca textual FTS em mensagens (RF-CHT-06)
CREATE OR REPLACE FUNCTION fn_atualizar_busca_mensagens() RETURNS trigger
  LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.removida_em IS NOT NULL THEN
    NEW.busca := NULL;
  ELSE
    NEW.busca := to_tsvector('portuguese', unaccent(COALESCE(NEW.conteudo_texto, '')));
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER "trg_mensagens_busca" BEFORE INSERT OR UPDATE OF "conteudo_texto", "removida_em" ON "mensagens"
  FOR EACH ROW EXECUTE FUNCTION fn_atualizar_busca_mensagens();
CREATE INDEX "idx_mensagens_busca" ON "mensagens" USING gin ("busca");

-- 5. Auditoria interna: auditor não audita o próprio departamento (RN-AUD-01)
CREATE OR REPLACE FUNCTION fn_validar_auditor_departamento() RETURNS trigger
  LANGUAGE plpgsql
AS $$
DECLARE
  v_dept_auditor int4;
BEGIN
  SELECT u.departamento_id INTO v_dept_auditor
    FROM usuarios u
   WHERE u.empresa_id = NEW.empresa_id AND u.id = NEW.auditor_id;
  IF v_dept_auditor IS NOT NULL AND v_dept_auditor = NEW.departamento_id THEN
    RAISE EXCEPTION 'Auditor não pode auditar o próprio departamento (RN-AUD-01).'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER "trg_auditorias_auditor_departamento" BEFORE INSERT OR UPDATE OF "auditor_id", "departamento_id" ON "auditorias"
  FOR EACH ROW EXECUTE FUNCTION fn_validar_auditor_departamento();

-- 6. Multiempresa: tenant imutável + RLS ENABLE/FORCE + isolamento (LAC-03)
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'conversas', 'conversa_participantes', 'mensagens', 'mensagem_recibos', 'reunioes_online',
    'blogs', 'blog_autores', 'hotsites', 'hotsite_blocos', 'newsletters', 'newsletter_envios',
    'newsletter_eventos', 'tv_locais', 'tv_programacoes', 'tv_itens',
    'stories', 'reconhecimentos', 'selos_perfil', 'classificados', 'comunidades', 'comunidade_membros',
    'tipos_holerite', 'importacoes_holerite', 'holerites', 'holerite_ciencias', 'holerite_divergencias',
    'vagas', 'etapas_vaga', 'candidatos', 'candidaturas', 'indicacoes', 'avaliacoes_candidato',
    'grupos_atendimento', 'grupo_atendimento_membros', 'categorias_chamado', 'chamados',
    'chamado_interacoes', 'chamado_avaliacoes',
    'obras', 'exemplares', 'emprestimos', 'reservas_obra', 'obra_avaliacoes',
    'planos_auditoria', 'modelos_checklist', 'perguntas_checklist', 'auditorias',
    'respostas_auditoria', 'nao_conformidades', 'acoes_corretivas',
    'convites_externos', 'compartilhamentos_externos', 'formularios_publicos',
    'respostas_formulario_publico', 'denuncias'
  ] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OF empresa_id ON %I FOR EACH ROW EXECUTE FUNCTION fn_impedir_troca_empresa()',
      'trg_' || t || '_empresa_imutavel', t);
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON %I FOR ALL USING (empresa_id = fn_empresa_atual()) WITH CHECK (empresa_id = fn_empresa_atual())',
      'pol_' || t || '_isolamento_empresa', t);
  END LOOP;
END
$$;

-- 7. Holerites: RLS só-titular + RH com permissão específica (HOL.GERAL.GERENCIAR.TODOS),
--    sem acesso para Administrador geral (RN-HOL-01, CA-07, matriz 3.3).
CREATE OR REPLACE FUNCTION fn_usuario_rh_holerite(p_empresa_id int4) RETURNS boolean
  LANGUAGE sql STABLE
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM usuario_perfis up
      JOIN usuarios u ON u.empresa_id = up.empresa_id AND u.id = up.usuario_id
      JOIN perfis_acesso pa ON pa.empresa_id = up.empresa_id AND pa.id = up.perfil_id
      JOIN perfil_permissoes pp ON pp.empresa_id = pa.empresa_id AND pp.perfil_id = pa.id
      JOIN permissoes p ON p.id = pp.permissao_id
     WHERE up.empresa_id = p_empresa_id
       AND up.usuario_id = fn_usuario_atual()
       AND u.situacao = 'ATIVO'
       AND u.desligado_em IS NULL
       AND pa.excluido_em IS NULL
       AND p.codigo = 'HOL.GERAL.GERENCIAR.TODOS'
  )
$$;

CREATE POLICY "pol_holerites_titular_ou_rh_select" ON "holerites"
  AS RESTRICTIVE FOR SELECT
  USING (
    usuario_id = fn_usuario_atual()
    OR fn_usuario_rh_holerite(empresa_id)
    OR fn_escopo_ampliado('holerites')
  );
CREATE POLICY "pol_holerites_rh_write" ON "holerites"
  AS RESTRICTIVE FOR INSERT
  WITH CHECK (fn_usuario_rh_holerite(empresa_id) OR fn_escopo_ampliado('holerites'));
CREATE POLICY "pol_holerites_rh_update" ON "holerites"
  AS RESTRICTIVE FOR UPDATE
  USING (fn_usuario_rh_holerite(empresa_id) OR fn_escopo_ampliado('holerites'))
  WITH CHECK (fn_usuario_rh_holerite(empresa_id) OR fn_escopo_ampliado('holerites'));
CREATE POLICY "pol_holerites_rh_delete" ON "holerites"
  AS RESTRICTIVE FOR DELETE
  USING (fn_usuario_rh_holerite(empresa_id) OR fn_escopo_ampliado('holerites'));

CREATE POLICY "pol_holerite_ciencias_titular_ou_rh" ON "holerite_ciencias"
  AS RESTRICTIVE FOR ALL
  USING (usuario_id = fn_usuario_atual() OR fn_usuario_rh_holerite(empresa_id) OR fn_escopo_ampliado('holerite_ciencias'))
  WITH CHECK (usuario_id = fn_usuario_atual() OR fn_usuario_rh_holerite(empresa_id) OR fn_escopo_ampliado('holerite_ciencias'));

CREATE POLICY "pol_holerite_divergencias_titular_ou_rh" ON "holerite_divergencias"
  AS RESTRICTIVE FOR ALL
  USING (usuario_id = fn_usuario_atual() OR fn_usuario_rh_holerite(empresa_id) OR fn_escopo_ampliado('holerite_divergencias'))
  WITH CHECK (usuario_id = fn_usuario_atual() OR fn_usuario_rh_holerite(empresa_id) OR fn_escopo_ampliado('holerite_divergencias'));

-- 8. Chat: RLS por participação (RN-CHT-01). Acesso por auditoria usa escopo_ampliado.
CREATE POLICY "pol_conversas_participante_select" ON "conversas"
  AS RESTRICTIVE FOR SELECT
  USING (
    criado_por_id = fn_usuario_atual()
    OR EXISTS (
      SELECT 1
        FROM conversa_participantes cp
       WHERE cp.empresa_id = conversas.empresa_id
         AND cp.conversa_id = conversas.id
         AND cp.usuario_id = fn_usuario_atual()
         AND cp.saiu_em IS NULL
    )
    OR fn_escopo_ampliado('conversas')
  );
CREATE POLICY "pol_conversas_criador_insert" ON "conversas"
  AS RESTRICTIVE FOR INSERT
  WITH CHECK (criado_por_id = fn_usuario_atual() OR fn_escopo_ampliado('conversas'));
CREATE POLICY "pol_conversas_participante_update" ON "conversas"
  AS RESTRICTIVE FOR UPDATE
  USING (
    criado_por_id = fn_usuario_atual()
    OR EXISTS (
      SELECT 1
        FROM conversa_participantes cp
       WHERE cp.empresa_id = conversas.empresa_id
         AND cp.conversa_id = conversas.id
         AND cp.usuario_id = fn_usuario_atual()
         AND cp.saiu_em IS NULL
    )
    OR fn_escopo_ampliado('conversas')
  )
  WITH CHECK (empresa_id = fn_empresa_atual());

CREATE POLICY "pol_mensagens_participante" ON "mensagens"
  AS RESTRICTIVE FOR ALL
  USING (
    EXISTS (
      SELECT 1
        FROM conversa_participantes cp
       WHERE cp.empresa_id = mensagens.empresa_id
         AND cp.conversa_id = mensagens.conversa_id
         AND cp.usuario_id = fn_usuario_atual()
         AND cp.saiu_em IS NULL
    )
    OR fn_escopo_ampliado('mensagens')
  )
  WITH CHECK (
    (
      autor_id = fn_usuario_atual()
      AND EXISTS (
        SELECT 1
          FROM conversa_participantes cp
         WHERE cp.empresa_id = mensagens.empresa_id
           AND cp.conversa_id = mensagens.conversa_id
           AND cp.usuario_id = fn_usuario_atual()
           AND cp.saiu_em IS NULL
      )
    )
    OR fn_escopo_ampliado('mensagens')
  );

-- Garantia: nenhuma tabela com empresa_id sem RLS forçada
DO $$
DECLARE
  faltantes text;
BEGIN
  SELECT string_agg(c.relname, ', ') INTO faltantes
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'empresa_id' AND NOT a.attisdropped
   WHERE c.relkind = 'r'
     AND n.nspname = current_schema()
     AND NOT (c.relrowsecurity AND c.relforcerowsecurity);
  IF faltantes IS NOT NULL THEN
    RAISE EXCEPTION 'Tabelas com empresa_id sem RLS forçada: %', faltantes;
  END IF;
END
$$;

-- 9. Privilégios do runtime (somente se o papel existir)
DO $$
DECLARE
  t text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'master_intra_app') THEN
    RAISE NOTICE 'Papel master_intra_app inexistente: privilégios da Fase 3 não aplicados.';
    RETURN;
  END IF;

  FOREACH t IN ARRAY ARRAY[
    'conversas', 'conversa_participantes', 'mensagens', 'mensagem_recibos', 'reunioes_online',
    'blogs', 'blog_autores', 'hotsites', 'hotsite_blocos', 'newsletters', 'newsletter_envios',
    'newsletter_eventos', 'tv_locais', 'tv_programacoes', 'tv_itens',
    'stories', 'reconhecimentos', 'selos_perfil', 'classificados', 'comunidades', 'comunidade_membros',
    'tipos_holerite', 'importacoes_holerite', 'holerites', 'holerite_ciencias', 'holerite_divergencias',
    'vagas', 'etapas_vaga', 'candidatos', 'candidaturas', 'indicacoes', 'avaliacoes_candidato',
    'grupos_atendimento', 'grupo_atendimento_membros', 'categorias_chamado', 'chamados',
    'chamado_interacoes', 'chamado_avaliacoes',
    'obras', 'exemplares', 'emprestimos', 'reservas_obra', 'obra_avaliacoes',
    'planos_auditoria', 'modelos_checklist', 'perguntas_checklist', 'auditorias',
    'respostas_auditoria', 'nao_conformidades', 'acoes_corretivas',
    'convites_externos', 'compartilhamentos_externos', 'formularios_publicos',
    'respostas_formulario_publico', 'denuncias'
  ] LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO master_intra_app', t);
    EXECUTE format('GRANT USAGE, SELECT ON SEQUENCE %I TO master_intra_app', 'seq_' || t || '_id');
  END LOOP;
END
$$;
