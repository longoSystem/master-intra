# master-intra-api — Banco de dados (Fase 1)

PostgreSQL 12+ · Prisma 6 · multiempresa com RLS (ENABLE + FORCE).
Todos os comandos abaixo partem da **raiz do repositório**. O Prisma lê o `.env` da raiz via `prisma.config.ts`.

## 1. Passo do DBA (uma única vez por banco)

Quem executa é o DBA, com um papel administrativo **fora** da aplicação. As senhas são passadas como variáveis do psql e nunca ficam gravadas em arquivo:

```
psql -h <host> -U <usuario_dba> -d <banco> \
  -v senha_migration='<definida-pelo-dba>' \
  -v senha_runtime='<definida-pelo-dba>' \
  -f master-intra-api/prisma/sql/00_papeis_e_permissoes.sql
```

O script cria os seguintes papéis:

- `master_intra_migrator`: dono do schema `public`, aplica as migrations.
- `master_intra_app`: usado em runtime, só com DML e sujeito ao RLS.

Nenhum dos dois é SUPERUSER nem tem BYPASSRLS. O script também define os privilégios padrão e cria as extensões `pgcrypto`, `pg_trgm`, `unaccent` e `btree_gist`, que não são *trusted* no PG 12.

Em seguida, preencha no `.env` da raiz:

| Variável | Uso |
|---|---|
| `DATABASE_MIGRATION_URL` | conexão do `master_intra_migrator` (migrations e seeds) |
| `DATABASE_URL` | conexão do `master_intra_app` (runtime da API) |
| `FIELD_ENCRYPTION_KEY` / `HASH_PEPPER` | cifra de campos sensíveis e hash com *pepper* |
| `SEED_TEST_PASSWORD` | senha dos usuários do seed de teste (somente local) |

## 2. Migrations

```
npx --prefix master-intra-api prisma validate
npm run prisma:status --prefix master-intra-api
npm run prisma:migrate --prefix master-intra-api      # prisma migrate deploy
```

As migrations são aplicadas em ordem:

1. `20261223000000_verificar_extensoes`: aborta se faltar alguma extensão.
2. `20261223000100_inicial`: tabelas, PK/FK/UQ/IDX gerados pelo Prisma (nomes LAC-15).
3. `20261223000200_multiempresa_rls`: SQL complementar com sequências `seq_`, funções `fn_`, CHECKs `ck_`, índices parciais, gatilhos `trg_`, `tsvector`, RLS e políticas `pol_`, além dos GRANTs ao papel de runtime.
4. `20261223000300_estrutura_wave03`: responsabilidades/requisitos de cargos, `departamentos.responsavel_id` e o histórico `usuario_movimentacoes` (vigência), com `seq_usuario_movimentacoes_id`, `ck_usuario_movimentacoes_vigencia`, `trg_usuario_movimentacoes_empresa_imutavel`, RLS ENABLE+FORCE e `pol_usuario_movimentacoes_isolamento_empresa`.
5. `20261223000400_servicos_comuns_wave04`: colunas de agrupamento em `notificacoes` (`texto`, `chave_agrupamento`, `quantidade`, `atualizado_em`, `ck_notificacoes_quantidade`, índice parcial `uq_notificacoes_agrupamento_pendente`), `canal_notificacao.RESUMO_DIARIO`, `modulos_configuracao.grupo`, `bases_legais.modulo` e a tabela `parametros_empresa` (`seq_parametros_empresa_id`, `ck_parametros_empresa_valor_objeto`, `trg_parametros_empresa_empresa_imutavel`, RLS ENABLE+FORCE e `pol_parametros_empresa_isolamento_empresa`).
6. `20261223000500_comunicacao_wave05`: agendamento, seleção de destinatários, respostas rápidas, lembretes e cancelamento de comunicados; aprovação e versões de notícias; `noticia_avaliacoes` e `empresa_institucional`.
7. `20261223000600_perfil_social_wave06`: JSONB `dados_pessoais`/`contato` em `perfil_dados_pessoais`; moderação, edição, fixação, alvo e cartões automáticos em `publicacoes_sociais` (`uq_publicacoes_sociais_empresa_id_chave_automatica`); tabela `denuncias_publicacao` (`seq_denuncias_publicacao_id`, `trg_denuncias_publicacao_empresa_imutavel`, RLS ENABLE+FORCE e `pol_denuncias_publicacao_isolamento_empresa`).
8. `20261223000700_enquetes_contatos_softwares_wave07`: `enquete_perguntas` (quiz), dados complementares de `contatos_externos`, critérios de visibilidade e saúde do link em `softwares`.
9. `20261224000100_tipos_conteudo_fase2`: 17 valores novos em `tipo_conteudo`, em migration própria porque o PostgreSQL não permite usar o valor na mesma transação que o cria.
10. `20261224000200_tabelas_fase2`: 102 tabelas e 42 enums de EVE, GAL, AGE, IDE, BAS, CAP, REQ, RES, TAR, ARQ, DOC, CPA, IND e API, além de `seq_requisicoes_numero` (número da requisição).
11. `20261224000300_regras_rls_fase2`: CHECKs, unicidades parciais, `ex_reserva_slots_recurso_id_periodo`, gatilhos de reservas e de busca de arquivos, RLS ENABLE+FORCE com `pol_*_isolamento_empresa`, `pol_agenda_anotacoes_autor` e privilégios do runtime.
12. `20261224000400_parametro_base_conhecimento`: valor `BASE_CONHECIMENTO` em `chave_parametro` (pontuação, limite de upload e hosts de vídeo do módulo).

**Para alterar o schema:**

1. Edite `schema.prisma`.
2. Gere o diff com `prisma migrate diff --from-migrations ... --to-schema-datamodel ... --script`.
3. Revise o diff à mão.
4. Salve-o como nova pasta em `prisma/migrations/`.
5. Aplique com `migrate deploy`.

Não use `migrate dev`: ele exige shadow DB e CREATEDB. Também não aceite diffs que removam estes objetos, mantidos só em SQL:

- as sequências `seq_*`;
- as funções `fn_*` e os gatilhos `trg_*`;
- os CHECKs `ck_*`;
- os índices parciais `uq_unidades_empresa_id_matriz`, `uq_usuario_perfis_*`, `uq_autorizacoes_ficha_medica_titular_autorizado_ativa`, `uq_notificacoes_agrupamento_pendente` e `idx_tarefas_fila_pendentes`;
- os índices parciais ou com expressão da seção 3 da migration 11 (`uq_*`);
- a restrição de exclusão `ex_reserva_slots_recurso_id_periodo`;
- os índices `idx_conteudos_busca` e `idx_arquivos_busca` (os únicos que o `migrate diff` aponta como diferença);
- as políticas `pol_*`.

### Regras da Fase 2 que os serviços devem cumprir

- **Versão de fluxo imutável (RF-REQ-23):** depois de `PUBLICADA`, `versoes_fluxo`, `etapas_fluxo` e `campos_formulario` não mudam. Toda alteração cria outra versão, e a única transição permitida é `PUBLICADA` → `SUBSTITUIDA`. O banco garante no máximo uma versão publicada e um rascunho por fluxo; o restante cabe ao serviço.
- **Certificado imutável (RN-CAP-03):** `certificados` guarda o curso em `curso_snapshot`, e o runtime não tem UPDATE nem DELETE na tabela.
- **Somente inserção no runtime:** `sorteio_resultados`, `sorteio_ganhadores`, `certificados`, `tramites`, `documento_aberturas` e `downloads_arquivo`. Em `assinaturas`, o runtime só atualiza `desatualizada`, `desatualizada_em` e `atualizado_em`.
- **Reservas (CA-03):** slots `AGUARDANDO`, `APROVADA` e `UTILIZADA` bloqueiam o horário; `PENDENTE` (ainda não enviada) não bloqueia. O status do slot é copiado da reserva por gatilho: altere só `reservas.status`.
- **Rotas sem login:** a RLS exige a empresa antes da consulta. Na verificação de certificado e no OAuth da API, resolva a empresa pelo slug (por exemplo, `client_id` no formato `<slug>.<aleatório>`).

## 3. Contrato de contexto RLS (GUCs por transação)

Toda operação da API roda dentro de `UnidadeTrabalhoPrisma.executar(empresaId, op, opcoes?)`, que chama `set_config(..., true)` para os GUCs abaixo:

| GUC | Função SQL | Significado |
|---|---|---|
| `app.empresa_id_atual` | `fn_empresa_atual()` | empresa do contexto; sem ela nenhuma linha é visível |
| `app.usuario_id_atual` | `fn_usuario_atual()` | usuário titular (ficha médica, notificações, sessões…) |
| `app.escopo_ampliado` | `fn_escopo_ampliado(tabela)` | lista de tabelas administráveis além do titular: `credenciais_usuario`, `sessoes`, `solicitacoes_lgpd` |

A ficha médica e os contatos de emergência **não têm break-glass**. Só os leem o titular e quem tiver uma concessão válida: não revogada, não expirada e com o autorizado ativo. Desativar, desligar ou anonimizar um usuário revoga as concessões dele automaticamente (`trg_usuarios_revogar_concessoes`). `logs_auditoria` e `comunicado_eventos` são *append-only* para o papel de runtime.

## 4. Seeds

```
npm run seed --prefix master-intra-api
npm run seed --prefix master-intra-api -- --empresa-slug=minha-empresa --empresa-nome="Minha Empresa" --limite-unidades=5
npm run seed:test --prefix master-intra-api           # somente local
```

- `seed`: idempotente. Semeia módulos, permissões (matriz 3.3), perfis padrão (3.1) e bases legais. Com `--empresa-slug`, também provisiona uma empresa com perfis, módulos, finalidades, termos v1, política de privacidade v1 e configuração visual. Não cria usuários reais. Em empresas anteriores à Fase 2, aplica uma única vez as permissões, os módulos e os catálogos novos (`prisma/atualizarEmpresasFase2.ts`), sem desfazer o que o administrador mudou.
- `seed:test`: aborta se `NODE_ENV=production`, se faltar `--confirm-local` ou se `SEED_TEST_PASSWORD` estiver ausente. Cria duas empresas:
  - `empresa-a-teste`: só a matriz.
  - `empresa-b-teste`: matriz e 2 filiais, com limite de 3 unidades.

  Também cria ~30 usuários `@a.teste.invalid` / `@b.teste.invalid`, cobrindo todos os perfis, DPO, externo, inativo e troca de senha obrigatória, além de uma ficha médica com concessões válida, revogada e expirada.

  Para cada módulo da Fase 2, cria dados fictícios (`prisma/massaFase2.ts`): fluxo com desvio condicional, recursos com e sem responsável, documento com duas versões, curso com avaliação e outros. No fim, confirma que uma empresa não enxerga nem referencia registros da outra.

  Por fim, cria pela própria API os cenários CA-01, CA-04, CA-05 e CA-08 (`prisma/cenariosTeste.ts`), por isso exige o `.env` completo. Veja `automacao_wave/01_mvp_inicial/MASSA_TESTES_RESUMO.md`.

## 5. Teste de isolamento RLS

Rode com o papel de **runtime**. O script recusa superusuário e BYPASSRLS, e termina em ROLLBACK:

```
psql "<conexao-do-master_intra_app>" -f master-intra-api/prisma/sql/99_teste_isolamento_rls.sql
```

## 6. API da Wave 03 (auth, acessos, estrutura, usuários)

Todas as rotas ficam sob `/api/v1`. O contexto RLS (empresa e usuário) vem **somente** do access token validado. Um recurso de outra empresa ou sem permissão de objeto responde 404.

| Prefixo | Endpoints |
|---|---|
| `/auth` | `POST login`, `login/mfa`, `refresh`, `logout`, `esqueci-senha`, `redefinir-senha`, `trocar-senha`, `mfa/ativar`, `mfa/confirmar`, `aceitar-termos`; `GET eu`, `sessoes`, `termos-pendentes`; `DELETE sessoes/:id` |
| `/publico` | `GET empresas/:slug/login-config` (404 para slug desconhecido ou empresa inativa) |
| `/acessos` | `GET permissoes`; `perfis` (listar/obter/criar/`PATCH :id`, `POST :id/inativar`, `POST :id/reativar`); `usuarios/:usuario_id/perfis` (listar/atribuir/remover, RN-ADM-01/02) |
| `/estrutura` | `unidades`, `departamentos`, `cargos` (+ `PUT :id/competencias`), `competencias`, `segmentos` (+ `GET :id/previa`, `POST previa`): listar/obter/criar/alterar, `POST :id/inativar`, `POST :id/reativar`, `DELETE :id` (409 se houver vínculos); `GET meu-cargo` |
| `/usuarios` | listar/obter/criar/alterar, `GET :id/movimentacoes`, `POST :id/inativar`, `POST :id/reativar`, `POST :id/transferir-atividades`, `POST importacao/simular`, `POST importacao/aplicar` |

- **Sessão:** access JWT curto (`sub`, `empresa_id`, `sid`). O refresh é opaco, rotativo e fica no cookie `mi_refresh` (HttpOnly, Secure, SameSite=Strict, path `/api/v1/auth`). O banco guarda só o hash. Reusar um refresh revogado revoga a família inteira. Ociosidade: `SESSION_IDLE_MINUTES_ADMIN` (30) ou `SESSION_IDLE_MINUTES_DEFAULT` (480).
- **Senhas:** Argon2id, mínimo de 12 caracteres e lista de senhas comuns. Usuários criados por cadastro ou importação não recebem senha: definem a primeira pelo fluxo `esqueci-senha` → `redefinir-senha` (token de uso único, `PASSWORD_RESET_TTL_MINUTES`).
- **Inativação:** revoga as sessões na mesma transação (o access token é revalidado a cada requisição). As concessões de ficha médica caem pelo gatilho do banco.
- **Importação CSV:** inativar mais de 10% dos usuários ativos exige que **outro** administrador reenvie o mesmo arquivo com `aprovacao_id`.
- **OIDC (opcional):** só é registrado com `OIDC_ENABLED=true` e as variáveis `OIDC_ISSUER_URL`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` e `OIDC_REDIRECT_URI`. Rotas: `GET /auth/oidc/iniciar?empresa=<slug>` e `GET /auth/oidc/retorno`. O usuário precisa existir e estar ativo na empresa.
- **Parâmetros de segurança da empresa** (`PUT /admin/seguranca`): valem a partir do próximo login. A inatividade só pode encurtar o limite do ambiente e o tamanho da senha nunca fica abaixo de 12. Com validade ligada, senha inicial nunca trocada conta como vencida.
- **Testes de integração:** `src/modulos/integracaoBanco.test.ts` usa `DATABASE_URL_TEST` (ver "Testes de integração" no README da raiz).
- **Testes:** `npm test` roda Vitest com fakes em memória (`src/__testes__/memoria.ts`, isolamento por empresa) e `app.inject`. `npx tsc -p tsconfig.test.json` faz a checagem de tipos dos testes.

## 7. API da Fase 2, Wave 02 (eventos, galerias, agenda e ideias)

| Prefixo | Endpoints |
|---|---|
| `/eventos` | eventos (CRUD), `:id/capa`, `POST :id/participacao`, `:id/participantes`, `minhas-participacoes`, `:id/fotos` (envio 202, `reprocessar`, `arquivo`, `miniatura`); `sorteios` (criar/alterar, `POST`/`DELETE :id/inscricao`, `POST :id/executar`, `POST :id/cancelar`, `GET :id/auditoria`, `minhas-participacoes`) |
| `/galerias` | `categorias`, `albuns` (com `:id/fotos`, `fotos/progresso`, `fotos/reprocessar`), `videos` (com `:id/arquivo`), `pedidos-remocao` (`POST :id/analise`) |
| `/agenda` | `GET /`, `proximos`, `convites`, `disponibilidade/:usuario_id`, `relatorio`, `sincronizacao`; `eventos` (com `POST :id/resposta`), `feriados`, `anotacoes` |
| `/ideias` | `campanhas` (com `encerrar` e `ideias`), `GET /`, `POST acompanhamento`, `:id/voto`, `:id/comentarios`, `PUT :id/avaliacao`, `POST :id/situacao`, `:id/premio`, `:id/tarefa` |

- **Fotos:** o `sharp` gera, pela fila, o arquivo sem metadados e a miniatura; o original nunca é servido. Excluir foto, vídeo, álbum ou evento apaga os arquivos pela tarefa `arquivo.remover`, sem esperar o prazo de guarda. A linha do anexo permanece, porque a mídia a referencia.
- **Integrações pendentes:** a sincronização externa da agenda usa `SincronizadorAgendaNulo`; `POST /ideias/:id/tarefa` cria a tarefa pelo port `CriadorTarefas`, e as reservas produzem `agenda.reserva_confirmada` e `agenda.reserva_cancelada` (seção 10).

## 8. API da Fase 2, Wave 03 (base de conhecimento e capacitação)

| Prefixo | Endpoints |
|---|---|
| `/conhecimento` | `inicio`, `sugestoes?termo=`, `GET`/`POST /`, `:id` (GET/PUT/DELETE), `:id/capa`, `:id/anexos/:anexo_id`, `POST :id/decisao`, `:id/revisao`, `:id/arquivar`, `:id/desarquivar`; `:id/versoes` (com `:numero` e `comparacao?de=&ate=`); `:id/respostas` (com `POST :resposta_id/melhor`); `assuntos`, `areas`, `configuracao`, `pontuacao`, `pendencias` |
| `/capacitacao` | `painel`, `pendencias`, `areas`; `cursos` (CRUD, `capa`, `grade`, `avaliacao`, `obrigatoriedades`, `POST publicar`, `inscrever`, `iniciar`, `concluir`, `aulas/:aula_id` com `arquivo` e `progresso`, `avaliacao/tentativas`); `certificados` (com `:id/arquivo`); `trilhas`; `equipe` (com `exportar`) |
| `/publico/certificados/:codigo` | sem sessão, 30 requisições por minuto; devolve curso, carga, datas e iniciais do titular |

- **Conhecimento:** manual e fluxo ficam fora do ar até a aprovação de outra pessoa, inclusive depois de editados. Conteúdo vencido continua acessível, com selo; o autor é avisado a partir de 30 dias antes.
- **Capacitação:** a conclusão exige 100% das aulas obrigatórias (todas, se nenhuma for obrigatória) e, havendo avaliação, a aprovação. O certificado guarda um snapshot do curso e não muda depois. O job diário matricula quem passa a casar com as regras de obrigatoriedade; o vencimento avisa o colaborador e o superior.

## 9. API da Fase 2, Wave 04 (requisições e fluxos)

| Prefixo | Endpoints |
|---|---|
| `/requisicoes` | `GET`/`POST /`, `:id` (GET/PUT), `POST :id/tramites`, `:id/anexos/:anexo_id`, `PUT :id/etiquetas`; `catalogo`, `fluxos/:id` ("Saber mais"), `caixas`, `meus-fluxos`, `indicadores`; `etiquetas` e `delegacoes` (com `:id`) |
| `/requisicoes/fluxos/:id` | `relatorio`, `indicadores`, `produtividade` e `exportar`, com `?de=&ate=` de até 366 dias |
| `/requisicoes/gestao` | `areas` (com `:id`), `fluxos` (com `:id`); `fluxos/:id/versoes` (com `:versao_id`), `PUT rascunho`, `POST publicar`, `POST simular` |

- **Versões:** a publicada é imutável e a requisição fica na versão em que foi aberta. Desvios são condições declarativas, só avançam no fluxo, e destino nulo conclui.
- **Prazo:** horas úteis de segunda a sexta, 9h às 12h e 13h às 18h, no fuso e com os feriados da unidade do solicitante. Devolver exige justificativa e pausa; o reenvio (`PUT :id` com `enviar: true`) retoma o tempo restante.
- **Responsável:** o solicitante nunca decide a própria requisição, nem por delegação. Etapa sem responsável disponível vai ao gestor do fluxo, com aviso; prazo vencido também o autoriza a decidir.
- **Fluxo sensível:** respostas, observações e justificativas são cifradas; relatórios saem como restritos e o administrador do módulo não vê a requisição.
- **Conclusão:** o port `PublicadorEventosRequisicao` recebe a requisição concluída na mesma transação. Até a integração da wave 06, a implementação é nula.

## 10. API da Fase 2, Wave 05 (reservas, tarefas e arquivos)

| Prefixo | Endpoints |
|---|---|
| `/reservas` | `GET`/`POST /`, `:id` (com `anexo`), `POST verificar`, `POST :id/decisao`, `:id/cancelar`, `:id/retirada`, `:id/devolucao`; `tipos` e `recursos` (com `:id`, `:id/foto`, `:id/calendario`, `:id/horarios`); `totais`, `painel` (com `exportar`) |
| `/tarefas` | `GET`/`POST /`, `:id` (GET/PUT/DELETE), `resumo`, `quadro`, `exportar`; `POST :id/situacao`, `:id/atribuir`, `:id/assumir`; `:id/subtarefas`, `:id/checklists`, `:id/comentarios`, `:id/horas`, `:id/anexos`; `areas` (com `:id` e `:id/atividades`) |
| `/arquivos` | `GET /` (busca), `conteudo?pasta_id=`; `pastas` (com `:id`, `:id/permissoes` e `POST :id/arquivos`); `:id` (GET/PUT/DELETE), `:id/permissoes`, `:id/versoes` (com `POST :numero/restaurar`), `:id/pre-visualizacao`, `:id/download`, `:id/downloads`, `POST :id/links`; `links/:token`; `lixeira` (com `POST :id/restaurar`) |

- **Reservas:** a constraint `ex_reserva_slots_recurso_id_periodo` decide a disputa; quem perde recebe 409. O pedido pendente bloqueia o horário por até 24 horas úteis, ou até o início da reserva, e expira por job a cada 5 minutos. Na repetição, cada data é uma reserva da mesma `serie_id`; com conflito, a API responde 409 com a lista, e `somente_livres: true` grava só as datas livres.
- **Tarefas:** "vencida" é derivada da data de entrega e nunca gravada. Quem executa conclui; só quem pediu, ou o responsável pela área, reabre ou aceita (`ARQUIVADA`). Só participantes veem a área.
- **Arquivos:** níveis `VER` < `BAIXAR` < `EDITAR` < `GERENCIAR`, herdados até a primeira pasta com `herda: false`. Sem acesso, 404; nível insuficiente, 403. O link de download só guarda o hash do token, expira, serve só a quem o gerou e deixa de valer se a permissão for retirada. A lixeira é expurgada após 30 dias.
- **Busca em arquivos:** cobre o nome e, em `txt` e `csv`, o texto. PDF e documentos de escritório ainda não têm extração de texto.
- **Teste de concorrência (CA-03):** `src/modulos/integracaoOperacional.test.ts`, com `DATABASE_URL_TEST`.
