# Automação Wave — `master-intra` (Fase 2 — Produtividade e pessoas)

Prompts ordenados por dependência e orquestradores Python interoperáveis (`auto_code_claude.py` e `auto_code_agy.py`) para implementação da Fase 2 do `master-intra`, conforme o roteiro da seção 11 de `planejamento/plano-master-intra/MasterIntra-Requisitos.md`.

> **Pré-requisitos:** a automação `automacao_wave/01_mvp_inicial/` deve estar **100% concluída** (todas as etapas em `.etapas_concluidas` e gates verdes). O runner valida a existência de `planejamento/`, `master-intra-api/`, `master-intra-web/`, `packages/contratos/` na raiz antes de iniciar. As decisões arquiteturais adotadas estão em [LACUNAS_PLANEJAMENTO.md](../01_mvp_inicial/LACUNAS_PLANEJAMENTO.md) (Node/TS + Fastify + Prisma + Zod + SOLID; SPA Vue 3 + Vite + Tailwind; SaaS multiempresa com matriz e filiais; PostgreSQL 12 com `FORCE ROW LEVEL SECURITY` fail-closed via `set_config('app.empresa_id_atual'/'app.usuario_id_atual', …, true)` transacional e papéis separados sem `BYPASSRLS`; cifra de campos sensíveis). Para telas, consulte [INDICE_VISUAL_REFERENCIAS.md](../01_mvp_inicial/INDICE_VISUAL_REFERENCIAS.md).

## Ordem das automações

1. `automacao_wave/01_mvp_inicial/` — Fase 1 (EST, ADM, AUT, GER, NOT, INI, PER, LGP, COM, AVI, NTC, INS, CAN-01, SOC, ANI, ENQ, CTT, SOF)
2. `automacao_wave/02_fase2_produtividade_pessoas/` — Fase 2 (EVE, GAL, AGE, IDE, BAS, CAP, REQ, RES, TAR, ARQ, DOC, CPA, IND, API)
3. `automacao_wave/03_fase3_expansao/` — Fase 3 (CHT, CAN, ENG, HOL, REC, HLP, BIB, AUD, EXT)

Cada pasta só deve ser executada depois que a anterior estiver concluída.

## Estrutura

- `prompts/` — 11 prompts autocontidos em ordem alfabética/execução (`01` a `11`).
- `automacao_common.py` — módulo compartilhado (validação de raiz e subpastas obrigatórias, lock, checkpoint, log unificado, retry, detecção de cota e gates; sem limite de timeout).
- `auto_code_claude.py` — executor via `claude` (`claude-opus-5-5`, `--effort medium`).
- `auto_code_agy.py` — executor via `agy` (`gemini-4-hydrogen-medium`, `--effort medium`).
- `.etapas_concluidas` — checkpoint compartilhado entre os dois scripts (criado na execução).
- `.etapas_falhadas` — registro de etapas com falha para uso com `--retry-failed`.
- `controle_execucao.log` — log unificado append-only (UTF-8).
- `.automacao.lock` — trava de concorrência criada apenas durante execução ativa.

## Uso (sempre a partir da raiz `master-intra/`)

```powershell
# Listar etapas pendentes (não chama a CLI)
python automacao_wave/02_fase2_produtividade_pessoas/auto_code_claude.py --dry-run
python automacao_wave/02_fase2_produtividade_pessoas/auto_code_agy.py --dry-run

# Executar todas as pendentes
python automacao_wave/02_fase2_produtividade_pessoas/auto_code_claude.py
python automacao_wave/02_fase2_produtividade_pessoas/auto_code_agy.py

# Opções úteis
python automacao_wave/02_fase2_produtividade_pessoas/auto_code_claude.py --only 01_banco_schema_fase2_e_seeds
python automacao_wave/02_fase2_produtividade_pessoas/auto_code_agy.py --from 08_frontend_base_conhecimento_e_capacitacao
python automacao_wave/02_fase2_produtividade_pessoas/auto_code_agy.py --retry-failed
```

## Gates de validação por etapa

| Etapa | Gate |
|---|---|
| `01_banco_schema_fase2_e_seeds` | `db` |
| `02_backend_eventos_galerias_agenda_e_ideias` | `be` |
| `03_backend_base_conhecimento_e_capacitacao` | `be` |
| `04_backend_requisicoes_construtor_de_fluxos` | `be` |
| `05_backend_reservas_tarefas_e_arquivos` | `be` |
| `06_backend_documentos_campanhas_indicadores_e_api` | `be` |
| `07_frontend_eventos_galerias_agenda_e_ideias` | `fe` |
| `08_frontend_base_conhecimento_e_capacitacao` | `fe` |
| `09_frontend_requisicoes_e_reservas` | `fe` |
| `10_frontend_tarefas_arquivos_documentos_campanhas_e_indicadores` | `fe` |
| `11_integracao_testes_fase2` | `all` |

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
