-- =============================================================================
-- Migration complementar (SQL manual): objetos que o Prisma não modela.
-- 1. Renomeação de sequences (seq_<tabela>_<coluna>)
-- 2. Funções de contexto (fn_empresa_atual, fn_usuario_atual, fn_escopo_ampliado)
-- 3. CHECKs e índices parciais
-- 4. Triggers de integridade (tenant imutável, matriz, limite de unidades,
--    lotação, revogação de concessões, anonimato de voto, busca textual)
-- 5. RLS fail-closed (ENABLE + FORCE) e políticas
-- 6. Privilégios finos do papel de runtime
--
-- ATENÇÃO: ao gerar novas migrations com `prisma migrate diff`, revise o SQL e remova
-- qualquer DROP dos objetos abaixo (o Prisma não os conhece). Lista no README da API.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Sequences: <tabela>_<coluna>_seq -> seq_<tabela>_<coluna>
--    (os DEFAULT nextval referenciam o OID, então continuam válidos)
-- -----------------------------------------------------------------------------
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

-- -----------------------------------------------------------------------------
-- 2. Funções de contexto (GUCs definidos por transação via set_config(..., true))
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_empresa_atual() RETURNS int4
  LANGUAGE sql STABLE
AS $$ SELECT NULLIF(current_setting('app.empresa_id_atual', true), '')::int4 $$;

CREATE OR REPLACE FUNCTION fn_usuario_atual() RETURNS int4
  LANGUAGE sql STABLE
AS $$ SELECT NULLIF(current_setting('app.usuario_id_atual', true), '')::int4 $$;

-- Escopo ampliado e estreito por tabela (lista separada por vírgula). Usado apenas por
-- serviços administrativos/DPO em credenciais_usuario, sessoes e solicitacoes_lgpd.
-- Nunca é considerado nas políticas da ficha médica.
CREATE OR REPLACE FUNCTION fn_escopo_ampliado(p_tabela text) RETURNS boolean
  LANGUAGE sql STABLE
AS $$
  SELECT COALESCE(p_tabela = ANY (string_to_array(NULLIF(current_setting('app.escopo_ampliado', true), ''), ',')), false)
$$;

-- Definido apenas pelo trigger de revogação automática de concessões.
CREATE OR REPLACE FUNCTION fn_revogacao_usuario() RETURNS int4
  LANGUAGE sql STABLE
AS $$ SELECT NULLIF(current_setting('app.revogacao_usuario_id', true), '')::int4 $$;

-- Numeração sequencial atômica por empresa (ex.: número do comunicado).
CREATE OR REPLACE FUNCTION fn_incrementar_contador_empresa(p_chave text) RETURNS int4
  LANGUAGE sql VOLATILE
AS $$
  INSERT INTO contadores_empresa (empresa_id, chave, valor, atualizado_em)
  VALUES (fn_empresa_atual(), p_chave, 1, now())
  ON CONFLICT (empresa_id, chave)
  DO UPDATE SET valor = contadores_empresa.valor + 1, atualizado_em = now()
  RETURNING valor
$$;

-- -----------------------------------------------------------------------------
-- 3. CHECKs
-- -----------------------------------------------------------------------------
ALTER TABLE empresas
  ADD CONSTRAINT ck_empresas_limite_unidades CHECK (limite_unidades > 0),
  ADD CONSTRAINT ck_empresas_slug CHECK (slug ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$');

ALTER TABLE empresa_identificadores
  ADD CONSTRAINT ck_empresa_identificadores_slug CHECK (slug ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$');

ALTER TABLE modulos
  ADD CONSTRAINT ck_modulos_fase CHECK (fase BETWEEN 1 AND 3);

ALTER TABLE unidades
  ADD CONSTRAINT ck_unidades_tipo_matriz CHECK (
    (tipo = 'MATRIZ' AND matriz_id IS NULL) OR (tipo = 'FILIAL' AND matriz_id IS NOT NULL)
  ),
  ADD CONSTRAINT ck_unidades_uf CHECK (uf IS NULL OR uf ~ '^[A-Z]{2}$'),
  ADD CONSTRAINT ck_unidades_cep CHECK (cep IS NULL OR cep ~ '^[0-9]{8}$');

ALTER TABLE contadores_empresa
  ADD CONSTRAINT ck_contadores_empresa_valor CHECK (valor >= 0);

ALTER TABLE departamentos
  ADD CONSTRAINT ck_departamentos_superior CHECK (superior_id IS NULL OR superior_id <> id);

ALTER TABLE usuarios
  ADD CONSTRAINT ck_usuarios_email_minusculo CHECK (email = lower(email)),
  ADD CONSTRAINT ck_usuarios_superior CHECK (superior_id IS NULL OR superior_id <> id);

ALTER TABLE credenciais_usuario
  ADD CONSTRAINT ck_credenciais_usuario_tentativas_falhas CHECK (tentativas_falhas >= 0);

ALTER TABLE autorizacoes_ficha_medica
  ADD CONSTRAINT ck_autorizacoes_ficha_medica_titular_autorizado CHECK (titular_id <> autorizado_id),
  ADD CONSTRAINT ck_autorizacoes_ficha_medica_periodo CHECK (expira_em IS NULL OR expira_em > concedido_em);

ALTER TABLE anexos
  ADD CONSTRAINT ck_anexos_tamanho_bytes CHECK (tamanho_bytes > 0);

ALTER TABLE tarefas_fila
  ADD CONSTRAINT ck_tarefas_fila_tentativas CHECK (tentativas >= 0 AND max_tentativas > 0);

ALTER TABLE comunicados
  ADD CONSTRAINT ck_comunicados_conclusao CHECK (
    ((status = 'CONCLUIDO') = (concluido_em IS NOT NULL AND motivo_conclusao IS NOT NULL))
    AND (motivo_conclusao IS DISTINCT FROM 'MANUAL' OR concluido_por_id IS NOT NULL)
  ),
  ADD CONSTRAINT ck_comunicados_numero CHECK (numero > 0);

ALTER TABLE banners
  ADD CONSTRAINT ck_banners_periodo CHECK (inicio_em IS NULL OR fim_em IS NULL OR fim_em > inicio_em);

ALTER TABLE enquetes
  ADD CONSTRAINT ck_enquetes_periodo CHECK (fim_em IS NULL OR fim_em > inicio_em);

ALTER TABLE mensagens_aniversario
  ADD CONSTRAINT ck_mensagens_aniversario_remetente CHECK (remetente_id <> destinatario_id);

ALTER TABLE configuracoes_sistema
  ADD CONSTRAINT ck_configuracoes_sistema_cores CHECK (
    cor_primaria ~ '^#[0-9A-Fa-f]{6}$' AND cor_destaque ~ '^#[0-9A-Fa-f]{6}$'
  );

ALTER TABLE modulos_configuracao
  ADD CONSTRAINT ck_modulos_configuracao_cor CHECK (cor ~ '^#[0-9A-Fa-f]{6}$');

-- -----------------------------------------------------------------------------
-- 3b. Índices parciais (PostgreSQL 12: sem NULLS NOT DISTINCT)
-- -----------------------------------------------------------------------------
CREATE UNIQUE INDEX uq_unidades_empresa_id_matriz
  ON unidades (empresa_id) WHERE tipo = 'MATRIZ' AND excluido_em IS NULL;

CREATE UNIQUE INDEX uq_usuario_perfis_empresa_id_usuario_id_perfil_id
  ON usuario_perfis (empresa_id, usuario_id, perfil_id) WHERE modulo IS NULL;

CREATE UNIQUE INDEX uq_usuario_perfis_usuario_perfil_modulo
  ON usuario_perfis (empresa_id, usuario_id, perfil_id, modulo) WHERE modulo IS NOT NULL;

CREATE UNIQUE INDEX uq_autorizacoes_ficha_medica_titular_autorizado_ativa
  ON autorizacoes_ficha_medica (empresa_id, titular_id, autorizado_id) WHERE revogado_em IS NULL;

CREATE INDEX idx_tarefas_fila_pendentes
  ON tarefas_fila (executar_em) WHERE status = 'PENDENTE';

-- -----------------------------------------------------------------------------
-- 4. Triggers de integridade
-- -----------------------------------------------------------------------------

-- 4.1 empresa_id imutável
CREATE OR REPLACE FUNCTION fn_impedir_troca_empresa() RETURNS trigger
  LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.empresa_id IS DISTINCT FROM OLD.empresa_id THEN
    RAISE EXCEPTION 'empresa_id é imutável (tabela %)', TG_TABLE_NAME
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END
$$;

-- 4.2 Matriz: o alvo de matriz_id precisa ser MATRIZ ativa; uma matriz com filiais não muda de tipo
CREATE OR REPLACE FUNCTION fn_validar_matriz_unidade() RETURNS trigger
  LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.matriz_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM unidades m
     WHERE m.empresa_id = NEW.empresa_id
       AND m.id = NEW.matriz_id
       AND m.tipo = 'MATRIZ'
       AND m.excluido_em IS NULL
  ) THEN
    RAISE EXCEPTION 'matriz_id deve apontar para a unidade MATRIZ ativa da mesma empresa'
      USING ERRCODE = 'check_violation';
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.tipo = 'MATRIZ' AND NEW.tipo <> 'MATRIZ' AND EXISTS (
    SELECT 1 FROM unidades f
     WHERE f.empresa_id = OLD.empresa_id AND f.matriz_id = OLD.id AND f.excluido_em IS NULL
  ) THEN
    RAISE EXCEPTION 'A matriz possui filiais ativas e não pode mudar de tipo'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END
$$;

CREATE TRIGGER trg_unidades_matriz
  BEFORE INSERT OR UPDATE OF tipo, matriz_id ON unidades
  FOR EACH ROW EXECUTE FUNCTION fn_validar_matriz_unidade();

-- 4.3 Limite de unidades ativas por empresa (trava a linha da empresa: sem corrida)
CREATE OR REPLACE FUNCTION fn_validar_limite_unidades() RETURNS trigger
  LANGUAGE plpgsql
AS $$
DECLARE
  v_limite int4;
  v_ativas int4;
BEGIN
  IF NEW.excluido_em IS NOT NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.excluido_em IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT e.limite_unidades INTO v_limite
    FROM empresas e
   WHERE e.id = NEW.empresa_id
     FOR UPDATE;

  IF v_limite IS NULL THEN
    RAISE EXCEPTION 'Empresa % inexistente ou fora do contexto atual', NEW.empresa_id
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT count(*) INTO v_ativas
    FROM unidades u
   WHERE u.empresa_id = NEW.empresa_id
     AND u.excluido_em IS NULL
     AND u.id <> NEW.id;

  IF v_ativas + 1 > v_limite THEN
    RAISE EXCEPTION 'Limite de % unidade(s) ativa(s) atingido para a empresa', v_limite
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END
$$;

CREATE TRIGGER trg_unidades_limite
  BEFORE INSERT OR UPDATE OF excluido_em ON unidades
  FOR EACH ROW EXECUTE FUNCTION fn_validar_limite_unidades();

-- 4.4 Lotação: usuarios.unidade_id precisa constar em usuario_unidades (verificado no COMMIT)
CREATE OR REPLACE FUNCTION fn_validar_unidade_acesso_usuario() RETURNS trigger
  LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.unidade_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM usuario_unidades uu
     WHERE uu.empresa_id = NEW.empresa_id
       AND uu.usuario_id = NEW.id
       AND uu.unidade_id = NEW.unidade_id
  ) THEN
    RAISE EXCEPTION 'A unidade de lotação do usuário % precisa constar em usuario_unidades', NEW.id
      USING ERRCODE = 'foreign_key_violation';
  END IF;
  RETURN NULL;
END
$$;

CREATE CONSTRAINT TRIGGER trg_usuarios_unidade_acesso
  AFTER INSERT OR UPDATE OF unidade_id ON usuarios
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION fn_validar_unidade_acesso_usuario();

CREATE OR REPLACE FUNCTION fn_proteger_unidade_lotacao() RETURNS trigger
  LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM usuarios u
     WHERE u.empresa_id = OLD.empresa_id
       AND u.id = OLD.usuario_id
       AND u.unidade_id = OLD.unidade_id
  ) AND NOT EXISTS (
    SELECT 1 FROM usuario_unidades uu
     WHERE uu.empresa_id = OLD.empresa_id
       AND uu.usuario_id = OLD.usuario_id
       AND uu.unidade_id = OLD.unidade_id
  ) THEN
    RAISE EXCEPTION 'Não é possível remover o acesso à unidade de lotação do usuário %', OLD.usuario_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;
  RETURN NULL;
END
$$;

CREATE CONSTRAINT TRIGGER trg_usuario_unidades_lotacao
  AFTER DELETE OR UPDATE ON usuario_unidades
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION fn_proteger_unidade_lotacao();

-- 4.5 Revogação automática das concessões da ficha médica (decisão 13.7)
CREATE OR REPLACE FUNCTION fn_revogar_concessoes_usuario() RETURNS trigger
  LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.situacao IN ('INATIVO', 'BLOQUEADO')
     OR NEW.desligado_em IS NOT NULL
     OR NEW.anonimizado_em IS NOT NULL THEN
    PERFORM set_config('app.revogacao_usuario_id', NEW.id::text, true);
    UPDATE autorizacoes_ficha_medica a
       SET revogado_em = now(), atualizado_em = now()
     WHERE a.empresa_id = NEW.empresa_id
       AND a.revogado_em IS NULL
       AND (a.titular_id = NEW.id OR a.autorizado_id = NEW.id);
    PERFORM set_config('app.revogacao_usuario_id', '', true);
  END IF;
  RETURN NULL;
END
$$;

CREATE TRIGGER trg_usuarios_revogar_concessoes
  AFTER UPDATE OF situacao, desligado_em, anonimizado_em ON usuarios
  FOR EACH ROW EXECUTE FUNCTION fn_revogar_concessoes_usuario();

-- 4.6 Voto: anônimo => usuario_id nulo; identificado => usuario_id obrigatório (LAC-12)
CREATE OR REPLACE FUNCTION fn_validar_voto_enquete() RETURNS trigger
  LANGUAGE plpgsql
AS $$
DECLARE
  v_anonima boolean;
BEGIN
  SELECT e.anonima INTO v_anonima
    FROM enquete_opcoes o
    JOIN enquetes e ON e.empresa_id = o.empresa_id AND e.id = o.enquete_id
   WHERE o.empresa_id = NEW.empresa_id AND o.id = NEW.opcao_id;

  IF v_anonima IS NULL THEN
    RAISE EXCEPTION 'Opção de enquete inexistente' USING ERRCODE = 'foreign_key_violation';
  END IF;
  IF v_anonima AND NEW.usuario_id IS NOT NULL THEN
    RAISE EXCEPTION 'Voto em enquete anônima não pode identificar o usuário' USING ERRCODE = 'check_violation';
  END IF;
  IF NOT v_anonima AND NEW.usuario_id IS NULL THEN
    RAISE EXCEPTION 'Voto em enquete identificada exige usuario_id' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER trg_enquete_votos_anonimato
  BEFORE INSERT OR UPDATE ON enquete_votos
  FOR EACH ROW EXECUTE FUNCTION fn_validar_voto_enquete();

-- 4.7 Busca textual (portuguese + unaccent). Trigger, pois unaccent() não é IMMUTABLE.
CREATE OR REPLACE FUNCTION fn_atualizar_busca_conteudos() RETURNS trigger
  LANGUAGE plpgsql
AS $$
BEGIN
  NEW.busca :=
       setweight(to_tsvector('portuguese', unaccent(COALESCE(NEW.titulo, ''))), 'A')
    || setweight(to_tsvector('portuguese', unaccent(COALESCE(NEW.resumo, ''))), 'B')
    || setweight(to_tsvector('portuguese', unaccent(regexp_replace(COALESCE(NEW.corpo_html, ''), '<[^>]+>', ' ', 'g'))), 'C');
  RETURN NEW;
END
$$;

CREATE TRIGGER trg_conteudos_busca
  BEFORE INSERT OR UPDATE OF titulo, resumo, corpo_html ON conteudos
  FOR EACH ROW EXECUTE FUNCTION fn_atualizar_busca_conteudos();

CREATE INDEX idx_conteudos_busca ON conteudos USING gin (busca);

-- -----------------------------------------------------------------------------
-- 5. RLS fail-closed
-- -----------------------------------------------------------------------------

-- 5.1 Tabelas multiempresa: trigger de tenant imutável + ENABLE/FORCE + isolamento
DO $$
DECLARE
  t text;
  v_tabelas text[] := ARRAY[
    'empresa_identificadores', 'unidades', 'usuario_unidades', 'contadores_empresa',
    'departamentos', 'cargos', 'competencias', 'cargo_competencias', 'segmentos',
    'segmento_membros', 'usuarios', 'credenciais_usuario', 'perfis_acesso',
    'perfil_permissoes', 'usuario_perfis', 'sessoes', 'tokens_recuperacao_senha',
    'termos_versoes', 'aceites_termos', 'perfil_dados_pessoais', 'etiquetas',
    'usuario_etiquetas', 'itens_curriculo', 'fichas_medicas', 'contatos_emergencia',
    'autorizacoes_ficha_medica', 'preferencias_privacidade', 'categorias', 'conteudos',
    'regras_visibilidade', 'comentarios', 'reacoes', 'visualizacoes', 'anexos',
    'rascunhos', 'logs_auditoria', 'tarefas_fila', 'notificacoes',
    'preferencias_notificacao', 'finalidades_comunicado', 'comunicados',
    'comunicado_destinatarios', 'comunicado_posicionamentos', 'comunicado_eventos',
    'avisos_vistos', 'noticias_detalhe', 'paginas_institucionais', 'banners',
    'publicacoes_sociais', 'publicacao_mencoes', 'mensagens_aniversario', 'enquetes',
    'enquete_opcoes', 'enquete_participacoes', 'enquete_votos', 'contatos_externos',
    'contato_etiquetas', 'softwares', 'software_favoritos', 'bases_legais',
    'consentimentos', 'solicitacoes_lgpd', 'incidentes_lgpd', 'configuracoes_sistema',
    'modulos_configuracao'
  ];
BEGIN
  FOREACH t IN ARRAY v_tabelas LOOP
    EXECUTE format(
      'CREATE TRIGGER %I BEFORE UPDATE OF empresa_id ON %I FOR EACH ROW EXECUTE FUNCTION fn_impedir_troca_empresa()',
      'trg_' || t || '_empresa_imutavel', t);
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY %I ON %I FOR ALL USING (empresa_id = fn_empresa_atual()) WITH CHECK (empresa_id = fn_empresa_atual())',
      'pol_' || t || '_isolamento_empresa', t);
  END LOOP;
END
$$;

-- 5.2 empresas: a linha da própria empresa (provisionamento usa nextval + contexto)
ALTER TABLE empresas ENABLE ROW LEVEL SECURITY;
ALTER TABLE empresas FORCE ROW LEVEL SECURITY;
CREATE POLICY pol_empresas_isolamento_empresa ON empresas
  FOR ALL USING (id = fn_empresa_atual()) WITH CHECK (id = fn_empresa_atual());

-- 5.3 empresa_identificadores: leitura de slugs ativos antes do login (resolução do tenant)
CREATE POLICY pol_empresa_identificadores_resolucao ON empresa_identificadores
  FOR SELECT USING (ativo);

-- 5.4 Ficha médica e contatos de emergência: titular OU concessão válida. Sem perfil,
--     sem escopo ampliado (zero break-glass). Escrita apenas pelo titular.
CREATE POLICY pol_fichas_medicas_titular_select ON fichas_medicas
  AS RESTRICTIVE FOR SELECT
  USING (
    usuario_id = fn_usuario_atual()
    OR EXISTS (
      SELECT 1
        FROM autorizacoes_ficha_medica a
        JOIN usuarios u ON u.empresa_id = a.empresa_id AND u.id = a.autorizado_id
       WHERE a.empresa_id = fichas_medicas.empresa_id
         AND a.titular_id = fichas_medicas.usuario_id
         AND a.autorizado_id = fn_usuario_atual()
         AND a.escopo IN ('FICHA', 'AMBOS')
         AND a.revogado_em IS NULL
         AND (a.expira_em IS NULL OR a.expira_em > now())
         AND u.situacao = 'ATIVO'
         AND u.desligado_em IS NULL
    )
  );
CREATE POLICY pol_fichas_medicas_titular_insert ON fichas_medicas
  AS RESTRICTIVE FOR INSERT WITH CHECK (usuario_id = fn_usuario_atual());
CREATE POLICY pol_fichas_medicas_titular_update ON fichas_medicas
  AS RESTRICTIVE FOR UPDATE USING (usuario_id = fn_usuario_atual()) WITH CHECK (usuario_id = fn_usuario_atual());
CREATE POLICY pol_fichas_medicas_titular_delete ON fichas_medicas
  AS RESTRICTIVE FOR DELETE USING (usuario_id = fn_usuario_atual());

CREATE POLICY pol_contatos_emergencia_titular_select ON contatos_emergencia
  AS RESTRICTIVE FOR SELECT
  USING (
    usuario_id = fn_usuario_atual()
    OR EXISTS (
      SELECT 1
        FROM autorizacoes_ficha_medica a
        JOIN usuarios u ON u.empresa_id = a.empresa_id AND u.id = a.autorizado_id
       WHERE a.empresa_id = contatos_emergencia.empresa_id
         AND a.titular_id = contatos_emergencia.usuario_id
         AND a.autorizado_id = fn_usuario_atual()
         AND a.escopo IN ('CONTATOS', 'AMBOS')
         AND a.revogado_em IS NULL
         AND (a.expira_em IS NULL OR a.expira_em > now())
         AND u.situacao = 'ATIVO'
         AND u.desligado_em IS NULL
    )
  );
CREATE POLICY pol_contatos_emergencia_titular_insert ON contatos_emergencia
  AS RESTRICTIVE FOR INSERT WITH CHECK (usuario_id = fn_usuario_atual());
CREATE POLICY pol_contatos_emergencia_titular_update ON contatos_emergencia
  AS RESTRICTIVE FOR UPDATE USING (usuario_id = fn_usuario_atual()) WITH CHECK (usuario_id = fn_usuario_atual());
CREATE POLICY pol_contatos_emergencia_titular_delete ON contatos_emergencia
  AS RESTRICTIVE FOR DELETE USING (usuario_id = fn_usuario_atual());

-- 5.5 Concessões: titular e autorizado veem as próprias linhas; só o titular cria/altera.
--     A revogação automática (trigger 4.5) só consegue gravar revogado_em preenchido.
CREATE POLICY pol_autorizacoes_ficha_medica_titular_select ON autorizacoes_ficha_medica
  AS RESTRICTIVE FOR SELECT
  USING (
    titular_id = fn_usuario_atual()
    OR autorizado_id = fn_usuario_atual()
    OR fn_revogacao_usuario() IN (titular_id, autorizado_id)
  );
CREATE POLICY pol_autorizacoes_ficha_medica_titular_insert ON autorizacoes_ficha_medica
  AS RESTRICTIVE FOR INSERT WITH CHECK (titular_id = fn_usuario_atual());
CREATE POLICY pol_autorizacoes_ficha_medica_titular_update ON autorizacoes_ficha_medica
  AS RESTRICTIVE FOR UPDATE
  USING (titular_id = fn_usuario_atual() OR fn_revogacao_usuario() IN (titular_id, autorizado_id))
  WITH CHECK (
    titular_id = fn_usuario_atual()
    OR (fn_revogacao_usuario() IN (titular_id, autorizado_id) AND revogado_em IS NOT NULL)
  );
CREATE POLICY pol_autorizacoes_ficha_medica_titular_delete ON autorizacoes_ficha_medica
  AS RESTRICTIVE FOR DELETE USING (titular_id = fn_usuario_atual());

-- 5.6 Notificações: o destinatário lê/marca/exclui; qualquer serviço da empresa pode criar.
CREATE POLICY pol_notificacoes_titular_select ON notificacoes
  AS RESTRICTIVE FOR SELECT USING (usuario_id = fn_usuario_atual());
CREATE POLICY pol_notificacoes_titular_update ON notificacoes
  AS RESTRICTIVE FOR UPDATE USING (usuario_id = fn_usuario_atual()) WITH CHECK (usuario_id = fn_usuario_atual());
CREATE POLICY pol_notificacoes_titular_delete ON notificacoes
  AS RESTRICTIVE FOR DELETE USING (usuario_id = fn_usuario_atual());

-- 5.7 Sessões, credenciais e solicitações LGPD: titular ou escopo ampliado explícito.
CREATE POLICY pol_sessoes_titular ON sessoes
  AS RESTRICTIVE FOR ALL
  USING (usuario_id = fn_usuario_atual() OR fn_escopo_ampliado('sessoes'))
  WITH CHECK (usuario_id = fn_usuario_atual() OR fn_escopo_ampliado('sessoes'));

CREATE POLICY pol_credenciais_usuario_titular ON credenciais_usuario
  AS RESTRICTIVE FOR ALL
  USING (usuario_id = fn_usuario_atual() OR fn_escopo_ampliado('credenciais_usuario'))
  WITH CHECK (usuario_id = fn_usuario_atual() OR fn_escopo_ampliado('credenciais_usuario'));

CREATE POLICY pol_solicitacoes_lgpd_titular ON solicitacoes_lgpd
  AS RESTRICTIVE FOR ALL
  USING (titular_id = fn_usuario_atual() OR fn_escopo_ampliado('solicitacoes_lgpd'))
  WITH CHECK (titular_id = fn_usuario_atual() OR fn_escopo_ampliado('solicitacoes_lgpd'));

-- 5.8 Garantia: nenhuma tabela com empresa_id pode ficar sem RLS forçada
DO $$
DECLARE
  v_sem_rls text;
BEGIN
  SELECT string_agg(c.relname, ', ' ORDER BY c.relname)
    INTO v_sem_rls
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = current_schema()
     AND c.relkind = 'r'
     AND (c.relname = 'empresas' OR EXISTS (
           SELECT 1 FROM pg_attribute a
            WHERE a.attrelid = c.oid AND a.attname = 'empresa_id' AND NOT a.attisdropped))
     AND NOT (c.relrowsecurity AND c.relforcerowsecurity);

  IF v_sem_rls IS NOT NULL THEN
    RAISE EXCEPTION 'Tabelas multiempresa sem RLS forçada: %', v_sem_rls;
  END IF;
END
$$;

-- -----------------------------------------------------------------------------
-- 6. Privilégios do runtime (master_intra_app). Reforça os DEFAULT PRIVILEGES do
--    script do DBA e restringe catálogos e trilhas imutáveis.
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'master_intra_app') THEN
    RAISE NOTICE 'Papel master_intra_app inexistente: privilégios de runtime não aplicados (execute prisma/sql/00_papeis_e_permissoes.sql e reaplique o bloco 6).';
    RETURN;
  END IF;

  EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA %I TO master_intra_app', current_schema());
  EXECUTE format('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA %I TO master_intra_app', current_schema());

  -- Catálogos globais: somente leitura
  REVOKE INSERT, UPDATE, DELETE, TRUNCATE
    ON modulos, permissoes, perfis_padrao, perfil_padrao_permissoes, bases_legais_padrao
    FROM master_intra_app;

  -- Trilhas append-only
  REVOKE UPDATE, DELETE, TRUNCATE ON logs_auditoria FROM master_intra_app;
  REVOKE UPDATE, DELETE, TRUNCATE ON comunicado_eventos FROM master_intra_app;

  -- Histórico de migrations: fora do alcance do runtime
  IF to_regclass('_prisma_migrations') IS NOT NULL THEN
    REVOKE ALL ON _prisma_migrations FROM master_intra_app;
  END IF;
END
$$;
