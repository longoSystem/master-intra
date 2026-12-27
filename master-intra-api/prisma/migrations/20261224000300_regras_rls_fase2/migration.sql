-- =============================================================================
-- Fase 2 / Wave 01 — objetos só-SQL: nomes de sequences, CHECKs, índices parciais,
-- exclusão de reservas (CA-03), triggers, RLS (LAC-03) e privilégios do runtime.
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
ALTER SEQUENCE "seq_requisicoes_numero" OWNED BY "requisicoes"."numero";

-- 2. CHECKs
-- EVE
ALTER TABLE "eventos" ADD CONSTRAINT "ck_eventos_periodo" CHECK ("termino_em" > "inicio_em");
ALTER TABLE "eventos" ADD CONSTRAINT "ck_eventos_vagas" CHECK ("vagas" IS NULL OR "vagas" > 0);
ALTER TABLE "evento_participantes" ADD CONSTRAINT "ck_evento_participantes_ordem_espera"
  CHECK (("situacao" = 'LISTA_ESPERA') = ("ordem_espera" IS NOT NULL));
ALTER TABLE "sorteios" ADD CONSTRAINT "ck_sorteios_datas" CHECK ("inscricoes_ate" < "sorteio_em");
ALTER TABLE "sorteio_premios" ADD CONSTRAINT "ck_sorteio_premios_quantidade" CHECK ("quantidade" > 0);
ALTER TABLE "sorteio_ganhadores" ADD CONSTRAINT "ck_sorteio_ganhadores_unidade_premio" CHECK ("unidade_premio" > 0);
-- GAL
ALTER TABLE "videos" ADD CONSTRAINT "ck_videos_origem" CHECK (
  ("origem" = 'ARQUIVO' AND "anexo_id" IS NOT NULL AND "url" IS NULL)
  OR ("origem" = 'LINK' AND "url" IS NOT NULL AND "url" ~* '^https://' AND "anexo_id" IS NULL));
ALTER TABLE "album_fotos" ADD CONSTRAINT "ck_album_fotos_metadados_removidos"
  CHECK ("status_processamento" <> 'PROCESSADA' OR "metadados_removidos_em" IS NOT NULL);
ALTER TABLE "pedidos_remocao_imagem" ADD CONSTRAINT "ck_pedidos_remocao_imagem_alvo"
  CHECK (num_nonnulls("album_foto_id", "evento_foto_id", "video_id") = 1);
ALTER TABLE "pedidos_remocao_imagem" ADD CONSTRAINT "ck_pedidos_remocao_imagem_decisao"
  CHECK ("status" NOT IN ('ACEITO', 'RECUSADO') OR ("analisado_por_id" IS NOT NULL AND "analisado_em" IS NOT NULL));
-- AGE
ALTER TABLE "agenda_eventos" ADD CONSTRAINT "ck_agenda_eventos_periodo" CHECK ("termino_em" >= "inicio_em");
ALTER TABLE "agenda_eventos" ADD CONSTRAINT "ck_agenda_eventos_lembrete" CHECK ("lembrete_minutos" IS NULL OR "lembrete_minutos" >= 0);
ALTER TABLE "agenda_eventos" ADD CONSTRAINT "ck_agenda_eventos_origem" CHECK (
  ("origem" = 'MANUAL' AND "reserva_id" IS NULL AND "evento_id" IS NULL)
  OR ("origem" = 'RESERVA' AND "reserva_id" IS NOT NULL AND "evento_id" IS NULL)
  OR ("origem" = 'EVENTO' AND "evento_id" IS NOT NULL AND "reserva_id" IS NULL));
-- IDE
ALTER TABLE "campanhas_ideias" ADD CONSTRAINT "ck_campanhas_ideias_periodo" CHECK ("termino_em" > "inicio_em");
ALTER TABLE "criterios_campanha" ADD CONSTRAINT "ck_criterios_campanha_peso" CHECK ("peso" > 0);
ALTER TABLE "ideias" ADD CONSTRAINT "ck_ideias_anonima" CHECK (
  ("anonima" AND "autor_id" IS NULL AND "codigo_acompanhamento_hash" IS NOT NULL)
  OR (NOT "anonima" AND "autor_id" IS NOT NULL AND "codigo_acompanhamento_hash" IS NULL));
ALTER TABLE "ideia_avaliacoes" ADD CONSTRAINT "ck_ideia_avaliacoes_nota" CHECK ("nota" BETWEEN 0 AND 10);
-- BAS
ALTER TABLE "itens_conhecimento" ADD CONSTRAINT "ck_itens_conhecimento_palavras" CHECK (cardinality("palavras_relacionadas") <= 3);
ALTER TABLE "itens_conhecimento" ADD CONSTRAINT "ck_itens_conhecimento_versao" CHECK ("versao_atual" > 0);
ALTER TABLE "itens_conhecimento" ADD CONSTRAINT "ck_itens_conhecimento_aprovacao"
  CHECK ("status_aprovacao" <> 'APROVADO' OR ("aprovado_por_id" IS NOT NULL AND "aprovado_em" IS NOT NULL));
ALTER TABLE "itens_conhecimento" ADD CONSTRAINT "ck_itens_conhecimento_url" CHECK ("url_externa" IS NULL OR "url_externa" ~* '^https://');
ALTER TABLE "versoes_item_conhecimento" ADD CONSTRAINT "ck_versoes_item_conhecimento_numero" CHECK ("numero" > 0);
ALTER TABLE "respostas_conhecimento" ADD CONSTRAINT "ck_respostas_conhecimento_melhor"
  CHECK ("melhor" = ("marcada_melhor_em" IS NOT NULL));
ALTER TABLE "pontuacoes_conhecimento" ADD CONSTRAINT "ck_pontuacoes_conhecimento_resposta"
  CHECK (("motivo" IN ('RESPOSTA', 'MELHOR_RESPOSTA')) = ("resposta_id" IS NOT NULL));
-- CAP
ALTER TABLE "cursos" ADD CONSTRAINT "ck_cursos_link" CHECK ("link" IS NULL OR "link" ~* '^https://');
ALTER TABLE "cursos" ADD CONSTRAINT "ck_cursos_carga_horaria" CHECK ("carga_horaria_segundos" IS NULL OR "carga_horaria_segundos" >= 0);
ALTER TABLE "cursos" ADD CONSTRAINT "ck_cursos_segunda_pagina"
  CHECK (NOT "certificado_segunda_pagina" OR ("certificado_habilitado" AND "certificado_descricao" IS NOT NULL));
ALTER TABLE "curso_aulas" ADD CONSTRAINT "ck_curso_aulas_url" CHECK ("url" IS NULL OR "url" ~* '^https://');
ALTER TABLE "avaliacoes" ADD CONSTRAINT "ck_avaliacoes_nota_minima" CHECK ("nota_minima" BETWEEN 0 AND 100);
ALTER TABLE "avaliacoes" ADD CONSTRAINT "ck_avaliacoes_max_tentativas" CHECK ("max_tentativas" IS NULL OR "max_tentativas" > 0);
ALTER TABLE "questoes" ADD CONSTRAINT "ck_questoes_peso" CHECK ("peso" > 0);
ALTER TABLE "matriculas" ADD CONSTRAINT "ck_matriculas_progresso" CHECK ("progresso" BETWEEN 0 AND 100);
ALTER TABLE "matriculas" ADD CONSTRAINT "ck_matriculas_tempo_total" CHECK ("tempo_total_segundos" >= 0);
ALTER TABLE "matriculas" ADD CONSTRAINT "ck_matriculas_conclusao"
  CHECK ("situacao" <> 'CONCLUIDO' OR ("progresso" = 100 AND "concluido_em" IS NOT NULL));
ALTER TABLE "progresso_aulas" ADD CONSTRAINT "ck_progresso_aulas_tempo" CHECK ("tempo_segundos" >= 0);
ALTER TABLE "tentativas_avaliacao" ADD CONSTRAINT "ck_tentativas_avaliacao_numero" CHECK ("numero" > 0);
ALTER TABLE "tentativas_avaliacao" ADD CONSTRAINT "ck_tentativas_avaliacao_nota" CHECK ("nota" IS NULL OR "nota" BETWEEN 0 AND 100);
ALTER TABLE "cursos_obrigatorios" ADD CONSTRAINT "ck_cursos_obrigatorios_alvo" CHECK (num_nonnulls("cargo_id", "departamento_id") = 1);
ALTER TABLE "cursos_obrigatorios" ADD CONSTRAINT "ck_cursos_obrigatorios_prazo" CHECK ("prazo_dias" > 0);
-- REQ
ALTER TABLE "versoes_fluxo" ADD CONSTRAINT "ck_versoes_fluxo_numero" CHECK ("numero" > 0);
ALTER TABLE "versoes_fluxo" ADD CONSTRAINT "ck_versoes_fluxo_publicacao"
  CHECK ("status" = 'RASCUNHO' OR ("publicada_em" IS NOT NULL AND "publicada_por_id" IS NOT NULL));
ALTER TABLE "etapas_fluxo" ADD CONSTRAINT "ck_etapas_fluxo_responsavel" CHECK (
  ("tipo_responsavel" = 'PESSOA' AND "responsavel_usuario_id" IS NOT NULL AND num_nonnulls("responsavel_segmento_id", "responsavel_cargo_id") = 0)
  OR ("tipo_responsavel" = 'GRUPO' AND "responsavel_segmento_id" IS NOT NULL AND num_nonnulls("responsavel_usuario_id", "responsavel_cargo_id") = 0)
  OR ("tipo_responsavel" = 'CARGO' AND "responsavel_cargo_id" IS NOT NULL AND num_nonnulls("responsavel_usuario_id", "responsavel_segmento_id") = 0)
  OR ("tipo_responsavel" = 'SUPERIOR' AND num_nonnulls("responsavel_usuario_id", "responsavel_segmento_id", "responsavel_cargo_id") = 0));
ALTER TABLE "etapas_fluxo" ADD CONSTRAINT "ck_etapas_fluxo_prazo" CHECK ("prazo_horas_uteis" IS NULL OR "prazo_horas_uteis" > 0);
ALTER TABLE "etapas_fluxo" ADD CONSTRAINT "ck_etapas_fluxo_regras_desvio" CHECK (jsonb_typeof("regras_desvio") = 'array');
-- Etapa ativa única (RN-REQ-01): existe exatamente quando a requisição está em andamento.
ALTER TABLE "requisicoes" ADD CONSTRAINT "ck_requisicoes_etapa_ativa"
  CHECK (("status" = 'EM_ANDAMENTO') = ("etapa_atual_id" IS NOT NULL));
ALTER TABLE "requisicoes" ADD CONSTRAINT "ck_requisicoes_envio"
  CHECK ("status" IN ('RASCUNHO', 'CANCELADA') OR "enviada_em" IS NOT NULL);
-- Devolvida pausa o prazo.
ALTER TABLE "requisicoes" ADD CONSTRAINT "ck_requisicoes_pausa"
  CHECK (("status" = 'DEVOLVIDA') = ("pausado_em" IS NOT NULL));
ALTER TABLE "requisicoes" ADD CONSTRAINT "ck_requisicoes_observacoes"
  CHECK (num_nonnulls("observacoes_html", "observacoes_cifradas") <= 1);
ALTER TABLE "requisicao_respostas" ADD CONSTRAINT "ck_requisicao_respostas_valor"
  CHECK (num_nonnulls("valor", "valor_cifrado") <= 1);
-- Reprovar e devolver exigem justificativa (CA-02), em claro ou cifrada.
ALTER TABLE "tramites" ADD CONSTRAINT "ck_tramites_justificativa" CHECK (
  num_nonnulls("justificativa", "justificativa_cifrada") <= 1
  AND ("acao" NOT IN ('REPROVAR', 'DEVOLVER')
    OR "justificativa_cifrada" IS NOT NULL
    OR length(btrim(COALESCE("justificativa", ''))) > 0));
ALTER TABLE "tramites" ADD CONSTRAINT "ck_tramites_encaminhamento"
  CHECK ("acao" <> 'ENCAMINHAR' OR "encaminhado_para_id" IS NOT NULL);
ALTER TABLE "delegacoes_aprovacao" ADD CONSTRAINT "ck_delegacoes_aprovacao_periodo" CHECK ("fim_em" > "inicio_em");
ALTER TABLE "delegacoes_aprovacao" ADD CONSTRAINT "ck_delegacoes_aprovacao_pessoas" CHECK ("delegante_id" <> "delegado_id");
ALTER TABLE "etiquetas_requisicao" ADD CONSTRAINT "ck_etiquetas_requisicao_cor" CHECK ("cor" ~ '^#[0-9A-Fa-f]{6}$');
-- RES
ALTER TABLE "recursos" ADD CONSTRAINT "ck_recursos_horario"
  CHECK ("abertura_minutos" >= 0 AND "fechamento_minutos" <= 1440 AND "fechamento_minutos" > "abertura_minutos");
ALTER TABLE "recursos" ADD CONSTRAINT "ck_recursos_intervalo" CHECK ("intervalo_minutos" BETWEEN 5 AND 1440);
ALTER TABLE "recursos" ADD CONSTRAINT "ck_recursos_dias_semana"
  CHECK (cardinality("dias_semana") BETWEEN 1 AND 7 AND "dias_semana" <@ ARRAY[0, 1, 2, 3, 4, 5, 6]);
ALTER TABLE "recursos" ADD CONSTRAINT "ck_recursos_antecedencia"
  CHECK ("antecedencia_minima_minutos" >= 0 AND ("antecedencia_maxima_dias" IS NULL OR "antecedencia_maxima_dias" > 0));
-- Pedido aguardando sempre expira (RN-RES-04).
ALTER TABLE "reservas" ADD CONSTRAINT "ck_reservas_expiracao" CHECK ("status" <> 'AGUARDANDO' OR "expira_em" IS NOT NULL);
ALTER TABLE "reserva_slots" ADD CONSTRAINT "ck_reserva_slots_periodo" CHECK ("fim_em" > "inicio_em");
ALTER TABLE "retiradas_devolucoes" ADD CONSTRAINT "ck_retiradas_devolucoes_devolucao"
  CHECK ("devolvido_em" IS NULL OR ("devolvido_em" >= "retirado_em" AND "recebido_por_id" IS NOT NULL));
ALTER TABLE "retiradas_devolucoes" ADD CONSTRAINT "ck_retiradas_devolucoes_quilometragem"
  CHECK ("quilometragem_retirada" >= 0 AND "quilometragem_devolucao" >= "quilometragem_retirada");
-- TAR
ALTER TABLE "areas_tarefa" ADD CONSTRAINT "ck_areas_tarefa_periodo" CHECK ("termino_em" >= "inicio_em");
ALTER TABLE "areas_tarefa" ADD CONSTRAINT "ck_areas_tarefa_horas_estimadas" CHECK ("horas_estimadas" >= 0);
ALTER TABLE "tarefas" ADD CONSTRAINT "ck_tarefas_estimativa" CHECK ("estimativa_minutos" >= 0);
ALTER TABLE "tarefas" ADD CONSTRAINT "ck_tarefas_conclusao" CHECK ("situacao" <> 'CONCLUIDA' OR "concluida_em" IS NOT NULL);
ALTER TABLE "registros_horas" ADD CONSTRAINT "ck_registros_horas_minutos" CHECK ("minutos" BETWEEN 1 AND 1440);
-- ARQ
ALTER TABLE "pastas" ADD CONSTRAINT "ck_pastas_pasta_pai" CHECK ("pasta_pai_id" <> "id");
ALTER TABLE "permissoes_pasta" ADD CONSTRAINT "ck_permissoes_pasta_beneficiario"
  CHECK (num_nonnulls("usuario_id", "departamento_id", "cargo_id", "segmento_id") <= 1);
ALTER TABLE "permissoes_arquivo" ADD CONSTRAINT "ck_permissoes_arquivo_beneficiario"
  CHECK (num_nonnulls("usuario_id", "departamento_id", "cargo_id", "segmento_id") <= 1);
ALTER TABLE "versoes_arquivo" ADD CONSTRAINT "ck_versoes_arquivo_numero" CHECK ("numero" > 0);
ALTER TABLE "lixeira" ADD CONSTRAINT "ck_lixeira_item" CHECK (num_nonnulls("pasta_id", "arquivo_id") = 1);
-- DOC
ALTER TABLE "documentos" ADD CONSTRAINT "ck_documentos_prazo" CHECK ("prazo_dias" > 0);
ALTER TABLE "versoes_documento" ADD CONSTRAINT "ck_versoes_documento_formato" CHECK (
  ("formato" = 'TEXTO' AND "corpo_html" IS NOT NULL AND "anexo_id" IS NULL)
  OR ("formato" = 'PDF' AND "anexo_id" IS NOT NULL AND "corpo_html" IS NULL));
ALTER TABLE "versoes_documento" ADD CONSTRAINT "ck_versoes_documento_hash" CHECK ("hash_sha256" ~ '^[0-9a-f]{64}$');
ALTER TABLE "documento_signatarios" ADD CONSTRAINT "ck_documento_signatarios_criterio" CHECK (
  ("criterio" = 'TODOS' AND num_nonnulls("departamento_id", "cargo_id") = 0)
  OR ("criterio" = 'DEPARTAMENTO' AND "departamento_id" IS NOT NULL AND "cargo_id" IS NULL)
  OR ("criterio" = 'CARGO' AND "cargo_id" IS NOT NULL AND "departamento_id" IS NULL));
ALTER TABLE "assinaturas" ADD CONSTRAINT "ck_assinaturas_desatualizada" CHECK ("desatualizada" = ("desatualizada_em" IS NOT NULL));
-- CPA
ALTER TABLE "automacoes_publicacao" ADD CONSTRAINT "ck_automacoes_publicacao_horario" CHECK ("horario_minutos" BETWEEN 0 AND 1439);
ALTER TABLE "calendario_campanhas" ADD CONSTRAINT "ck_calendario_campanhas_datas"
  CHECK ("dia_inicio" BETWEEN 1 AND 31 AND "dia_fim" BETWEEN 1 AND 31 AND "mes_inicio" BETWEEN 1 AND 12 AND "mes_fim" BETWEEN 1 AND 12);
ALTER TABLE "calendario_campanhas" ADD CONSTRAINT "ck_calendario_campanhas_cor" CHECK ("cor" ~ '^#[0-9A-Fa-f]{6}$');
ALTER TABLE "publicacoes_previstas" ADD CONSTRAINT "ck_publicacoes_previstas_alvo" CHECK (num_nonnulls("usuario_id", "campanha_id") = 1);
ALTER TABLE "execucoes_automacao" ADD CONSTRAINT "ck_execucoes_automacao_alvo" CHECK (num_nonnulls("usuario_id", "campanha_id") = 1);
-- IND
ALTER TABLE "acessos_registro" ADD CONSTRAINT "ck_acessos_registro_quantidade" CHECK ("quantidade" > 0);
ALTER TABLE "indicadores_agregados" ADD CONSTRAINT "ck_indicadores_agregados_tamanho_grupo" CHECK ("tamanho_grupo" >= 0);
-- API
ALTER TABLE "credenciais_api" ADD CONSTRAINT "ck_credenciais_api_limite" CHECK ("limite_por_minuto" > 0);
ALTER TABLE "webhooks" ADD CONSTRAINT "ck_webhooks_url" CHECK ("url" ~* '^https://');
ALTER TABLE "entregas_webhook" ADD CONSTRAINT "ck_entregas_webhook_tentativas" CHECK ("tentativas" >= 0);

-- 3. Unicidades parciais ou com nulos (PG 12 não tem NULLS NOT DISTINCT — LAC-05)
CREATE UNIQUE INDEX "uq_feriados_empresa_data_geral" ON "feriados" ("empresa_id", "data") WHERE "unidade_id" IS NULL;
CREATE UNIQUE INDEX "uq_feriados_empresa_unidade_data" ON "feriados" ("empresa_id", "unidade_id", "data") WHERE "unidade_id" IS NOT NULL;
CREATE UNIQUE INDEX "uq_respostas_conhecimento_melhor" ON "respostas_conhecimento" ("empresa_id", "item_id") WHERE "melhor" AND "excluido_em" IS NULL;
CREATE UNIQUE INDEX "uq_pontuacoes_conhecimento_item" ON "pontuacoes_conhecimento" ("empresa_id", "item_id", "motivo") WHERE "resposta_id" IS NULL;
CREATE UNIQUE INDEX "uq_pontuacoes_conhecimento_resposta" ON "pontuacoes_conhecimento" ("empresa_id", "resposta_id", "motivo") WHERE "resposta_id" IS NOT NULL;
CREATE UNIQUE INDEX "uq_versoes_fluxo_publicada" ON "versoes_fluxo" ("empresa_id", "fluxo_id") WHERE "status" = 'PUBLICADA';
CREATE UNIQUE INDEX "uq_versoes_fluxo_rascunho" ON "versoes_fluxo" ("empresa_id", "fluxo_id") WHERE "status" = 'RASCUNHO';
CREATE UNIQUE INDEX "uq_pastas_nome" ON "pastas" ("empresa_id", COALESCE("pasta_pai_id", 0), lower("nome")) WHERE "excluido_em" IS NULL;
CREATE UNIQUE INDEX "uq_arquivos_nome" ON "arquivos" ("empresa_id", "pasta_id", lower("nome")) WHERE "excluido_em" IS NULL;
CREATE UNIQUE INDEX "uq_permissoes_pasta_beneficiario" ON "permissoes_pasta"
  ("empresa_id", "pasta_id", COALESCE("usuario_id", 0), COALESCE("departamento_id", 0), COALESCE("cargo_id", 0), COALESCE("segmento_id", 0));
CREATE UNIQUE INDEX "uq_permissoes_arquivo_beneficiario" ON "permissoes_arquivo"
  ("empresa_id", "arquivo_id", COALESCE("usuario_id", 0), COALESCE("departamento_id", 0), COALESCE("cargo_id", 0), COALESCE("segmento_id", 0));
CREATE UNIQUE INDEX "uq_lixeira_pasta" ON "lixeira" ("empresa_id", "pasta_id") WHERE "pasta_id" IS NOT NULL AND "restaurado_em" IS NULL;
CREATE UNIQUE INDEX "uq_lixeira_arquivo" ON "lixeira" ("empresa_id", "arquivo_id") WHERE "arquivo_id" IS NOT NULL AND "restaurado_em" IS NULL;
CREATE UNIQUE INDEX "uq_documento_signatarios_todos" ON "documento_signatarios" ("empresa_id", "documento_id") WHERE "criterio" = 'TODOS';
CREATE UNIQUE INDEX "uq_publicacoes_previstas_alvo" ON "publicacoes_previstas"
  ("empresa_id", "automacao_id", COALESCE("usuario_id", 0), COALESCE("campanha_id", 0), "chave_periodo");
-- Complementa a unicidade pessoa + automação + período (RN-CPA-02) para campanhas do calendário.
CREATE UNIQUE INDEX "uq_execucoes_automacao_campanha" ON "execucoes_automacao"
  ("empresa_id", "automacao_id", "campanha_id", "chave_periodo") WHERE "campanha_id" IS NOT NULL;
CREATE UNIQUE INDEX "uq_indicadores_agregados_geral" ON "indicadores_agregados"
  ("empresa_id", "tipo", "data_referencia", COALESCE("unidade_id", 0), COALESCE("departamento_id", 0)) WHERE "modulo" IS NULL;
CREATE UNIQUE INDEX "uq_indicadores_agregados_modulo" ON "indicadores_agregados"
  ("empresa_id", "tipo", "data_referencia", COALESCE("unidade_id", 0), COALESCE("departamento_id", 0), "modulo") WHERE "modulo" IS NOT NULL;

-- 4. Reservas: sem sobreposição entre slots ativos do mesmo recurso (CA-03, RN-RES-01).
--    '[)' permite blocos contínuos (RN-RES-03). PENDENTE não bloqueia: o bloqueio começa
--    no envio, quando a reserva vira AGUARDANDO ou APROVADA. `recurso_id` já identifica a empresa.
CREATE OR REPLACE FUNCTION fn_preencher_reserva_slot() RETURNS trigger
  LANGUAGE plpgsql
AS $$
BEGIN
  SELECT r.status, r.recurso_id INTO STRICT NEW.status, NEW.recurso_id
    FROM reservas r
   WHERE r.empresa_id = NEW.empresa_id AND r.id = NEW.reserva_id;
  RETURN NEW;
END
$$;
CREATE TRIGGER "trg_reserva_slots_preencher" BEFORE INSERT OR UPDATE ON "reserva_slots"
  FOR EACH ROW EXECUTE FUNCTION fn_preencher_reserva_slot();

CREATE OR REPLACE FUNCTION fn_sincronizar_reserva_slots() RETURNS trigger
  LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE reserva_slots
     SET status = NEW.status, recurso_id = NEW.recurso_id, atualizado_em = now()
   WHERE empresa_id = NEW.empresa_id AND reserva_id = NEW.id;
  RETURN NULL;
END
$$;
CREATE TRIGGER "trg_reservas_sincronizar_slots" AFTER UPDATE OF "status", "recurso_id" ON "reservas"
  FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status OR OLD.recurso_id IS DISTINCT FROM NEW.recurso_id)
  EXECUTE FUNCTION fn_sincronizar_reserva_slots();

ALTER TABLE "reserva_slots" ADD CONSTRAINT "ex_reserva_slots_recurso_id_periodo"
  EXCLUDE USING gist ("recurso_id" WITH =, "periodo" WITH &&)
  WHERE ("status" IN ('AGUARDANDO', 'APROVADA', 'UTILIZADA'));

-- 5. Busca textual dos arquivos (mesmo padrão de `conteudos`)
CREATE OR REPLACE FUNCTION fn_atualizar_busca_arquivos() RETURNS trigger
  LANGUAGE plpgsql
AS $$
BEGIN
  NEW.busca :=
    setweight(to_tsvector('portuguese', unaccent(COALESCE(NEW.nome, ''))), 'A') ||
    setweight(to_tsvector('portuguese', unaccent(COALESCE(NEW.texto_extraido, ''))), 'C');
  RETURN NEW;
END
$$;
CREATE TRIGGER "trg_arquivos_busca" BEFORE INSERT OR UPDATE OF "nome", "texto_extraido" ON "arquivos"
  FOR EACH ROW EXECUTE FUNCTION fn_atualizar_busca_arquivos();
CREATE INDEX "idx_arquivos_busca" ON "arquivos" USING gin ("busca");

-- 6. Multiempresa: tenant imutável + RLS ENABLE/FORCE + isolamento (padrão da 000200)
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'eventos', 'evento_participantes', 'evento_fotos', 'sorteios', 'sorteio_premios', 'sorteio_inscricoes',
    'sorteio_resultados', 'sorteio_ganhadores', 'categorias_galeria', 'albuns', 'album_fotos', 'videos',
    'pedidos_remocao_imagem', 'agenda_eventos', 'agenda_convidados', 'agenda_anotacoes', 'feriados',
    'campanhas_ideias', 'criterios_campanha', 'ideias', 'ideia_votos', 'ideia_comentarios',
    'ideia_avaliacoes', 'ideia_retornos', 'assuntos_conhecimento', 'assunto_especialistas',
    'areas_conhecimento', 'itens_conhecimento', 'versoes_item_conhecimento',
    'itens_conhecimento_compartilhados', 'manual_topicos', 'manual_topico_arquivos', 'respostas_conhecimento',
    'pontuacoes_conhecimento', 'buscas_sem_solucao', 'cursos', 'curso_convidados', 'curso_modulos',
    'curso_aulas', 'avaliacoes', 'questoes', 'questao_opcoes', 'trilhas', 'trilha_cursos', 'matriculas',
    'progresso_aulas', 'tentativas_avaliacao', 'certificados', 'cursos_obrigatorios', 'areas_fluxo', 'fluxos',
    'versoes_fluxo', 'etapas_fluxo', 'campos_formulario', 'requisicoes', 'requisicao_respostas', 'tramites',
    'delegacoes_aprovacao', 'etiquetas_requisicao', 'requisicao_etiquetas', 'tipos_recurso', 'recursos',
    'recurso_responsaveis', 'reservas', 'reserva_slots', 'retiradas_devolucoes', 'areas_tarefa',
    'area_tarefa_participantes', 'tarefas', 'subtarefas', 'checklists', 'checklist_itens',
    'tarefa_comentarios', 'registros_horas', 'atividades_area', 'pastas', 'permissoes_pasta', 'arquivos',
    'permissoes_arquivo', 'versoes_arquivo', 'downloads_arquivo', 'lixeira', 'links_download', 'documentos',
    'versoes_documento', 'documento_signatarios', 'documento_aberturas', 'assinaturas',
    'automacoes_publicacao', 'calendario_campanhas', 'publicacoes_previstas', 'execucoes_automacao',
    'acessos_registro', 'indicadores_agregados', 'relatorios_agendados', 'relatorio_destinatarios',
    'credenciais_api', 'tokens_api', 'chamadas_api', 'webhooks', 'entregas_webhook', 'chaves_idempotencia'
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

-- Anotações da agenda: somente o próprio autor (RN-AGE-02)
CREATE POLICY "pol_agenda_anotacoes_autor" ON "agenda_anotacoes"
  AS RESTRICTIVE FOR ALL USING (autor_id = fn_usuario_atual()) WITH CHECK (autor_id = fn_usuario_atual());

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

-- 7. Privilégios do runtime (somente se o papel existir)
DO $$
DECLARE
  t text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'master_intra_app') THEN
    RAISE NOTICE 'Papel master_intra_app inexistente: privilégios da Fase 2 não aplicados.';
    RETURN;
  END IF;

  FOREACH t IN ARRAY ARRAY[
    'eventos', 'evento_participantes', 'evento_fotos', 'sorteios', 'sorteio_premios', 'sorteio_inscricoes',
    'sorteio_resultados', 'sorteio_ganhadores', 'categorias_galeria', 'albuns', 'album_fotos', 'videos',
    'pedidos_remocao_imagem', 'agenda_eventos', 'agenda_convidados', 'agenda_anotacoes', 'feriados',
    'campanhas_ideias', 'criterios_campanha', 'ideias', 'ideia_votos', 'ideia_comentarios',
    'ideia_avaliacoes', 'ideia_retornos', 'assuntos_conhecimento', 'assunto_especialistas',
    'areas_conhecimento', 'itens_conhecimento', 'versoes_item_conhecimento',
    'itens_conhecimento_compartilhados', 'manual_topicos', 'manual_topico_arquivos', 'respostas_conhecimento',
    'pontuacoes_conhecimento', 'buscas_sem_solucao', 'cursos', 'curso_convidados', 'curso_modulos',
    'curso_aulas', 'avaliacoes', 'questoes', 'questao_opcoes', 'trilhas', 'trilha_cursos', 'matriculas',
    'progresso_aulas', 'tentativas_avaliacao', 'certificados', 'cursos_obrigatorios', 'areas_fluxo', 'fluxos',
    'versoes_fluxo', 'etapas_fluxo', 'campos_formulario', 'requisicoes', 'requisicao_respostas', 'tramites',
    'delegacoes_aprovacao', 'etiquetas_requisicao', 'requisicao_etiquetas', 'tipos_recurso', 'recursos',
    'recurso_responsaveis', 'reservas', 'reserva_slots', 'retiradas_devolucoes', 'areas_tarefa',
    'area_tarefa_participantes', 'tarefas', 'subtarefas', 'checklists', 'checklist_itens',
    'tarefa_comentarios', 'registros_horas', 'atividades_area', 'pastas', 'permissoes_pasta', 'arquivos',
    'permissoes_arquivo', 'versoes_arquivo', 'downloads_arquivo', 'lixeira', 'links_download', 'documentos',
    'versoes_documento', 'documento_signatarios', 'documento_aberturas', 'assinaturas',
    'automacoes_publicacao', 'calendario_campanhas', 'publicacoes_previstas', 'execucoes_automacao',
    'acessos_registro', 'indicadores_agregados', 'relatorios_agendados', 'relatorio_destinatarios',
    'credenciais_api', 'tokens_api', 'chamadas_api', 'webhooks', 'entregas_webhook', 'chaves_idempotencia'
  ] LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO master_intra_app', t);
    EXECUTE format('GRANT USAGE, SELECT ON SEQUENCE %I TO master_intra_app', 'seq_' || t || '_id');
  END LOOP;
  GRANT USAGE, SELECT ON SEQUENCE "seq_requisicoes_numero" TO master_intra_app;

  -- Registros imutáveis: resultado do sorteio, certificados, trâmites, aberturas e downloads
  REVOKE UPDATE, DELETE, TRUNCATE
    ON "sorteio_resultados", "sorteio_ganhadores", "certificados", "tramites", "documento_aberturas", "downloads_arquivo"
    FROM master_intra_app;
  -- Assinaturas: só a marcação de desatualizada muda (RN-DOC-01)
  REVOKE UPDATE, DELETE, TRUNCATE ON "assinaturas" FROM master_intra_app;
  GRANT UPDATE ("desatualizada", "desatualizada_em", "atualizado_em") ON "assinaturas" TO master_intra_app;
END
$$;
