-- =============================================================================
-- MasterIntra — Prova manual de isolamento multiempresa e da ficha médica (RLS)
--
-- Pré-requisitos: migrations aplicadas e `npm run seed:test` executado (empresas
-- fictícias empresa-a-teste / empresa-b-teste). Execute com o papel de RUNTIME
-- (master_intra_app), nunca com superusuário ou papel com BYPASSRLS:
--
--   psql "<conexão do master_intra_app>" -f master-intra-api/prisma/sql/99_teste_isolamento_rls.sql
--
-- Tudo roda em uma transação desfeita no final (ROLLBACK): nenhum dado é alterado.
-- Cada verificação imprime "OK n" ou aborta com "FALHA n".
-- =============================================================================

\set ON_ERROR_STOP on

BEGIN;

DO $$
DECLARE
  v_a          int4;
  v_b          int4;
  v_qtd        int8;
  v_matriz_b   int4;
  v_unidade_b  int4;
  v_usuario_a  int4;
  v_titular    int4;
  v_revogado   int4;
  v_expirado   int4;
  v_valido     int4;
  v_admin      int4;
BEGIN
  IF (SELECT rolsuper OR rolbypassrls FROM pg_roles WHERE rolname = current_user) THEN
    RAISE EXCEPTION 'Execute este teste com o papel de runtime (sem SUPERUSER/BYPASSRLS)';
  END IF;

  -- 1. Sem contexto: nenhuma linha visível (fail-closed)
  PERFORM set_config('app.empresa_id_atual', '', true);
  PERFORM set_config('app.usuario_id_atual', '', true);
  SELECT count(*) INTO v_qtd FROM usuarios;
  IF v_qtd <> 0 THEN RAISE EXCEPTION 'FALHA 1: % usuário(s) visível(is) sem contexto', v_qtd; END IF;
  SELECT count(*) INTO v_qtd FROM empresas;
  IF v_qtd <> 0 THEN RAISE EXCEPTION 'FALHA 1: % empresa(s) visível(is) sem contexto', v_qtd; END IF;
  RAISE NOTICE 'OK 1: sem contexto, 0 linhas em usuarios e empresas';

  -- Resolução de tenant (única leitura global permitida)
  SELECT empresa_id INTO v_a FROM empresa_identificadores WHERE slug = 'empresa-a-teste';
  SELECT empresa_id INTO v_b FROM empresa_identificadores WHERE slug = 'empresa-b-teste';
  IF v_a IS NULL OR v_b IS NULL THEN
    RAISE EXCEPTION 'Empresas de teste não encontradas: execute npm run seed:test';
  END IF;

  -- Coleta de IDs da empresa B no contexto de B
  PERFORM set_config('app.empresa_id_atual', v_b::text, true);
  SELECT id INTO v_matriz_b FROM unidades WHERE tipo = 'MATRIZ' AND excluido_em IS NULL;
  SELECT id INTO v_unidade_b FROM unidades WHERE tipo = 'FILIAL' ORDER BY id LIMIT 1;

  -- 2. A não lê B
  PERFORM set_config('app.empresa_id_atual', v_a::text, true);
  SELECT count(*) INTO v_qtd FROM usuarios WHERE empresa_id = v_b;
  IF v_qtd <> 0 THEN RAISE EXCEPTION 'FALHA 2: A enxerga % usuário(s) de B', v_qtd; END IF;
  SELECT count(*) INTO v_qtd FROM unidades WHERE id IN (v_matriz_b, v_unidade_b);
  IF v_qtd <> 0 THEN RAISE EXCEPTION 'FALHA 2: A enxerga unidades de B'; END IF;
  RAISE NOTICE 'OK 2: empresa A não lê dados da empresa B';

  -- 3. A não escreve em B (UPDATE afeta 0 linhas; INSERT viola WITH CHECK)
  UPDATE usuarios SET nome = nome WHERE empresa_id = v_b;
  GET DIAGNOSTICS v_qtd = ROW_COUNT;
  IF v_qtd <> 0 THEN RAISE EXCEPTION 'FALHA 3: A alterou % usuário(s) de B', v_qtd; END IF;
  BEGIN
    INSERT INTO departamentos (empresa_id, nome) VALUES (v_b, 'Departamento invasor');
    RAISE EXCEPTION 'FALHA 3: A inseriu departamento em B';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
  RAISE NOTICE 'OK 3: empresa A não escreve na empresa B';

  -- 4. FK composta impede referência cruzada (usuário de A -> unidade de B)
  SELECT id INTO v_usuario_a FROM usuarios WHERE email = 'colaborador@a.teste.invalid';
  BEGIN
    INSERT INTO usuario_unidades (empresa_id, usuario_id, unidade_id) VALUES (v_a, v_usuario_a, v_unidade_b);
    RAISE EXCEPTION 'FALHA 4: FK cruzada aceita';
  EXCEPTION WHEN foreign_key_violation THEN
    NULL;
  END;
  RAISE NOTICE 'OK 4: FK composta rejeita unidade de outra empresa';

  -- 5. Limite de unidades: B (limite 3, já com matriz + 2 filiais) não cria a 4ª
  PERFORM set_config('app.empresa_id_atual', v_b::text, true);
  BEGIN
    INSERT INTO unidades (empresa_id, tipo, matriz_id, nome)
    VALUES (v_b, 'FILIAL', v_matriz_b, 'Filial excedente');
    RAISE EXCEPTION 'FALHA 5: 4ª unidade aceita';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;
  RAISE NOTICE 'OK 5: limite de unidades respeitado';

  -- 6. Ficha médica: titular e concessão válida leem; revogado, expirado e
  --    administrador geral não leem (zero break-glass)
  PERFORM set_config('app.empresa_id_atual', v_a::text, true);
  SELECT id INTO v_titular  FROM usuarios WHERE email = 'titular.ficha@a.teste.invalid';
  SELECT id INTO v_revogado FROM usuarios WHERE email = 'concessao.revogada@a.teste.invalid';
  SELECT id INTO v_expirado FROM usuarios WHERE email = 'concessao.expirada@a.teste.invalid';
  SELECT id INTO v_valido   FROM usuarios WHERE email = 'concessao.valida@a.teste.invalid';
  SELECT id INTO v_admin    FROM usuarios WHERE email = 'admin.geral@a.teste.invalid';

  PERFORM set_config('app.usuario_id_atual', v_titular::text, true);
  SELECT count(*) INTO v_qtd FROM fichas_medicas WHERE usuario_id = v_titular;
  IF v_qtd <> 1 THEN RAISE EXCEPTION 'FALHA 6: titular não lê a própria ficha'; END IF;

  PERFORM set_config('app.usuario_id_atual', v_valido::text, true);
  SELECT count(*) INTO v_qtd FROM fichas_medicas WHERE usuario_id = v_titular;
  IF v_qtd <> 1 THEN RAISE EXCEPTION 'FALHA 6: concessão válida não lê a ficha'; END IF;

  PERFORM set_config('app.usuario_id_atual', v_revogado::text, true);
  SELECT count(*) INTO v_qtd FROM fichas_medicas WHERE usuario_id = v_titular;
  IF v_qtd <> 0 THEN RAISE EXCEPTION 'FALHA 6: concessão revogada lê a ficha'; END IF;

  PERFORM set_config('app.usuario_id_atual', v_expirado::text, true);
  SELECT count(*) INTO v_qtd FROM fichas_medicas WHERE usuario_id = v_titular;
  IF v_qtd <> 0 THEN RAISE EXCEPTION 'FALHA 6: concessão expirada lê a ficha'; END IF;

  PERFORM set_config('app.usuario_id_atual', v_admin::text, true);
  PERFORM set_config('app.escopo_ampliado', 'fichas_medicas,contatos_emergencia', true);
  SELECT count(*) INTO v_qtd FROM fichas_medicas WHERE usuario_id = v_titular;
  IF v_qtd <> 0 THEN RAISE EXCEPTION 'FALHA 6: administrador lê a ficha'; END IF;
  PERFORM set_config('app.escopo_ampliado', '', true);
  RAISE NOTICE 'OK 6: ficha médica restrita ao titular e a concessões válidas';

  -- 7. Inativar o autorizado revoga a concessão automaticamente
  UPDATE usuarios SET situacao = 'INATIVO' WHERE id = v_valido;
  PERFORM set_config('app.usuario_id_atual', v_valido::text, true);
  SELECT count(*) INTO v_qtd FROM fichas_medicas WHERE usuario_id = v_titular;
  IF v_qtd <> 0 THEN RAISE EXCEPTION 'FALHA 7: concessão não revogada após inativação'; END IF;
  RAISE NOTICE 'OK 7: inativação do autorizado revoga a concessão';
END
$$;

ROLLBACK;
