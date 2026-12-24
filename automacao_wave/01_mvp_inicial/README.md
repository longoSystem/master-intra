# Automação Wave — `master-intra` (Fase 1 — MVP: base e comunicação oficial)

Prompts ordenados por dependência e orquestradores Python interoperáveis (`auto_code_claude.py` e `auto_code_agy.py`) para implementação da Fase 1 do `master-intra`, conforme o roteiro da seção 11 de `planejamento/plano-master-intra/MasterIntra-Requisitos.md`.

> **Pré-requisitos:** As decisões arquiteturais adotadas estão em [LACUNAS_PLANEJAMENTO.md](./LACUNAS_PLANEJAMENTO.md) (Node/TS + Fastify + Prisma + Zod + SOLID; SPA Vue 3 + Vite + Tailwind; SaaS multiempresa com matriz e filiais; PostgreSQL 12 com `FORCE ROW LEVEL SECURITY` fail-closed via `set_config('app.empresa_id_atual'/'app.usuario_id_atual', …, true)` transacional e papéis separados sem `BYPASSRLS`; cifra de campos sensíveis). O `.env` local é gerado pela etapa 01 com segredos aleatórios (nunca impressos); preencha manualmente apenas as chaves que ela indicar (credenciais do banco). Para telas, consulte [INDICE_VISUAL_REFERENCIAS.md](./INDICE_VISUAL_REFERENCIAS.md).

## Ordem das automações

1. `automacao_wave/01_mvp_inicial/` — Fase 1 (EST, ADM, AUT, GER, NOT, INI, PER, LGP, COM, AVI, NTC, INS, CAN-01, SOC, ANI, ENQ, CTT, SOF)
2. `automacao_wave/02_fase2_produtividade_pessoas/` — Fase 2 (EVE, GAL, AGE, IDE, BAS, CAP, REQ, RES, TAR, ARQ, DOC, CPA, IND, API)
3. `automacao_wave/03_fase3_expansao/` — Fase 3 (CHT, CAN, ENG, HOL, REC, HLP, BIB, AUD, EXT)

Cada pasta só deve ser executada depois que a anterior estiver concluída.

## Estrutura

- `prompts/` — 12 prompts autocontidos em ordem alfabética/execução (`01` a `12`).
- `automacao_common.py` — módulo compartilhado (validação de raiz e subpastas obrigatórias, lock, checkpoint, log unificado, retry, detecção de cota e gates; sem limite de timeout).
- `auto_code_claude.py` — executor via `claude` (`claude-opus-5-5`, `--effort medium`).
- `auto_code_agy.py` — executor via `agy` (`gemini-4-hydrogen-medium`, `--effort medium`).
- `.etapas_concluidas` — checkpoint compartilhado entre os dois scripts (criado na execução).
- `.etapas_falhadas` — registro de etapas com falha para uso com `--retry-failed`.
- `controle_execucao.log` — log unificado append-only (UTF-8).
- `.automacao.lock` — trava de concorrência criada apenas durante execução ativa.
- `LACUNAS_PLANEJAMENTO.md` — decisões arquiteturais adotadas e itens que aguardam confirmação (compartilhado pelas três fases).
- `INDICE_VISUAL_REFERENCIAS.md` — tokens de estilo e mapeamento das 92 telas de negócio (compartilhado pelas três fases).
- `MASSA_TESTES_RESUMO.md` — gerado pela etapa 12 (e atualizado nas fases seguintes).

## Uso (sempre a partir da raiz `master-intra/`)

```powershell
# Listar etapas pendentes (não chama a CLI)
python automacao_wave/01_mvp_inicial/auto_code_claude.py --dry-run
python automacao_wave/01_mvp_inicial/auto_code_agy.py --dry-run

# Executar todas as pendentes
python automacao_wave/01_mvp_inicial/auto_code_claude.py
python automacao_wave/01_mvp_inicial/auto_code_agy.py

# Opções úteis
python automacao_wave/01_mvp_inicial/auto_code_claude.py --only 01_setup_raiz_contratos_e_infra
python automacao_wave/01_mvp_inicial/auto_code_agy.py --from 08_frontend_setup_ds_auth_layout_e_inicio
python automacao_wave/01_mvp_inicial/auto_code_agy.py --retry-failed
```

## Gates de validação por etapa

| Etapa | Gate |
|---|---|
| `01_setup_raiz_contratos_e_infra` | `setup` |
| `02_banco_schema_fase1_rls_e_seeds` | `db` |
| `03_backend_estrutura_usuarios_acessos_e_auth` | `be` |
| `04_backend_servicos_comuns_notificacoes_e_lgpd` | `be` |
| `05_backend_comunicacao_oficial` | `be` |
| `06_backend_perfil_inicio_social_e_aniversariantes` | `be` |
| `07_backend_enquetes_contatos_e_softwares` | `be` |
| `08_frontend_setup_ds_auth_layout_e_inicio` | `fe` |
| `09_frontend_perfil_lgpd_e_administracao` | `fe` |
| `10_frontend_comunicacao_oficial` | `fe` |
| `11_frontend_social_enquetes_contatos_e_softwares` | `fe` |
| `12_integracao_testes_seguranca_e_auditoria` | `all` |

- **`setup`**: `npm run build --prefix packages/contratos` → `npm run build --prefix master-intra-api` → `npm run typecheck --prefix master-intra-web` → `npm run build --prefix master-intra-web`
- **`db`**: `npx --prefix master-intra-api prisma validate` → `npm run build --prefix master-intra-api`
- **`be`**: `npm run build --prefix packages/contratos` → `npm run build --prefix master-intra-api` → `npm test --prefix master-intra-api`
- **`fe`**: `npm run build --prefix packages/contratos` → `npm run typecheck --prefix master-intra-web` → `npm run build --prefix master-intra-web`
- **`all`**: `npm run build --prefix packages/contratos` → `npx --prefix master-intra-api prisma validate` → `npm run build --prefix master-intra-api` → `npm test --prefix master-intra-api` → `npm run typecheck --prefix master-intra-web` → `npm run build --prefix master-intra-web` → `npm test --prefix master-intra-web`

## Interoperabilidade e Retomada

- Os dois scripts compartilham `.etapas_concluidas` e `controle_execucao.log`.
- Se uma CLI atingir cota ou rate-limit, ela encerra com código `2` e registra `QUOTA_OR_RATE_LIMIT` no log; basta executar o outro script para retomar exatamente da etapa pendente.
- Uma etapa só é gravada em `.etapas_concluidas` quando a CLI encerra com exit code `0` **e** todos os gates de validação da etapa passam.

## Salvaguardas

- Os prompts proíbem `git commit`/`git push`, `npm run build:dev`/`npm run build:homolog`, comandos destrutivos no banco, leitura de `.env` e uso de `any`.
- As capturas em `planejamento/telas-modelo/telas-modelo-negocio/` são só referência funcional: os prompts proíbem copiar marca, textos, fotos ou nomes de pessoas reais.
- Migrations só são aplicadas quando `DATABASE_MIGRATION_URL` estiver preenchida; o script de papéis do banco (`master-intra-api/prisma/sql/00_papeis_e_permissoes.sql`) deve ser executado manualmente pelo administrador do PostgreSQL.
