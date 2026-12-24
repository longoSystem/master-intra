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
- o índice `idx_conteudos_busca`;
- as políticas `pol_*`.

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

- `seed`: idempotente. Semeia módulos, permissões (matriz 3.3), perfis padrão (3.1) e bases legais. Com `--empresa-slug`, também provisiona uma empresa com perfis, módulos, finalidades, termos v1, política de privacidade v1 e configuração visual. Não cria usuários reais.
- `seed:test`: aborta se `NODE_ENV=production`, se faltar `--confirm-local` ou se `SEED_TEST_PASSWORD` estiver ausente. Cria duas empresas:
  - `empresa-a-teste`: só a matriz.
  - `empresa-b-teste`: matriz e 2 filiais, com limite de 3 unidades.

  Também cria ~30 usuários `@a.teste.invalid` / `@b.teste.invalid`, cobrindo todos os perfis, DPO, externo, inativo e troca de senha obrigatória, além de uma ficha médica com concessões válida, revogada e expirada.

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
