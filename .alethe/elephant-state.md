# Elephant State — Invariantes do Projeto (Fullstack)

<!-- alethe:topologia:inicio -->
## Topologia & Stack Detectada
- **Estrutura:** Repositório único
- **Tecnologias:** TypeScript / Node.js / Vue 3
- **Validação Padrão:** `"C:/Users/longo.juliano/AppData/Local/Python/pythoncore-3.14-64/python.exe" .alethe/validate.py` → npx tsc --noEmit
- **Grafo Local:** Cache AST em `graphify-out/graph.json` (consulta via `.alethe/query_graph.py`).
- **Workspaces (Wave 01):** `packages/contratos` (`@master-intra/contratos`: enums `as const`, Zod, JSON `snake_case`, `idSchema` int positivo, erro `{codigo,mensagem,detalhes?,id_requisicao}`), `master-intra-api` (Fastify 5 ESM, `/api/v1`, `src/modulos/<modulo>/`, erros de domínio em `compartilhado/erros`, ports em `compartilhado/ports`), `master-intra-web` (Vue 3 + Vite + Tailwind, alias `@/`, textos em `src/i18n/pt-BR.ts`). Gates: build contratos → build api → typecheck/build web.
- **Banco (Wave 02):** Prisma 6 via `prisma.config.ts` na raiz (`.env` raiz; `DATABASE_MIGRATION_URL`=migrator, `DATABASE_URL`=app sem BYPASSRLS). Nomes LAC-15 (`pk_/fk_/uq_/idx_/ck_/trg_/fn_/pol_/seq_`), FKs compostas `(empresa_id, x_id)`. RLS ENABLE+FORCE em toda tabela com `empresa_id`; contexto só via `UnidadeTrabalho.executar(empresaId, op, {usuarioId?, escopoAmpliado?})` → GUCs `app.empresa_id_atual`/`app.usuario_id_atual`/`app.escopo_ampliado`. Migrations: `migrate diff` revisado + `migrate deploy` (nunca `migrate dev`); objetos SQL-only listados em `master-intra-api/README.md`.
- **API (Wave 03):** DI explícita via `ServicosAplicacao` (`src/composicao.ts`) → `construirAplicacao({ambiente, silenciarLogs, servicos?})`; contexto RLS só do access JWT (`sub`,`empresa_id`,`sid`) via `criarGuardas`; refresh opaco rotativo em cookie `mi_refresh`; sem permissão de objeto/tenant → 404; auditoria na mesma transação; testes com fakes em `src/__testes__/memoria.ts` + `app.inject` (`npx tsc -p tsconfig.test.json` checa tipos dos testes).
- **Serviços Comuns (Wave 04):** `ServicosAplicacao.comuns` via `comporServicosComuns` (`src/composicaoServicosComuns.ts`) + `worker?` (fila `tarefas_fila` SKIP LOCKED, `WORKER_ENABLED`/`WORKER_INTERVAL_MS`); visibilidade só por `ServicoVisibilidade`/`filtroSqlVisibilidadeConteudo` (lista, busca, contador, destinatários de notificação; invisível → 404); notificar sempre via port `Notificador` (nunca o autor da ação); parâmetros por empresa em `parametros_empresa`; fakes em `src/__testes__/memoriaWave04.ts`.
- **Comunicação (Wave 05):** `ServicosAplicacao.comunicacao` via `comporServicosComunicacao` (`src/composicaoComunicacao.ts`): módulos `comunicados` (snapshot de destinatários, conclusão 13.6 atômica com `FOR UPDATE`, tarefas no worker), `avisos`, `noticias`, `institucional`, `banners`; contratos em `contratos/src/comunicacao.ts`; fakes em `src/__testes__/memoriaWave05.ts`.
- **Perfil/Social (Wave 06):** `ServicosAplicacao.wave06` via `comporServicosWave06` (`src/composicaoWave06.ts`): `perfil`, `fichaMedica` (cifra por campo, zero break-glass: só titular ou concessão vigente `revogado_em IS NULL AND (expira_em IS NULL OR > now())`, senão 404; auditoria só metadados), `social` (id da publicação = id do conteúdo; enquetes/contatos externos via ports até a Wave 07), `aniversariantes` (nunca serializa ano; rotina diária idempotente por `chave_automatica`), `paginaInicial` (pendências por `ProvedorPendencias`); contratos em `contratos/src/{perfil,social,aniversariantes,inicio}.ts`; fakes em `src/__testes__/memoriaWave06.ts`.
<!-- alethe:topologia:fim -->

- **Frontend base (Wave 08):** HTTP só em `master-intra-web/src/servicos/` (`clienteHttp` com refresh single-flight; token só em memória), estado Pinia (`auth`/`empresa`/`layout`/`notificacoes`/`toast`), componentes em `src/componentes/{base,layout}`; telas usam `LayoutModulo`; guards em `roteador/index.ts` via `meta.{publica,etapaObrigatoria,permissao}` (sem permissão → mesma tela de não encontrado); tema runtime via `utils/tema.ts` (vars `--cor-*`).
## Regras Inegociáveis
1. **Tipagem & Contratos:** Zero uso de `any`; enums/constantes centralizados; rotas HTTP sem extensão e contratos (`props`, `emits`, DTOs) explicitamente tipados.
2. **Backend (Fastify + Prisma):** Validação explícita nos schemas do Fastify antes da camada de serviço; API retorna dados brutos limpos sem máscaras.
3. **Frontend (Vue 3 + TailwindCSS):** Novos componentes em `<script setup lang="ts">`; máscaras de formatação aplicadas exclusivamente na tela; UI/UX conforme a skill `gemini-frontend-design`.
4. **Integridade:** Preservar blocos comentados; nunca executar `npm run build:dev` ou `npm run build:homolog`.

## Últimos Commits (Auto-atualizado via Git Hook)
- [Setup] Claude Code (Opus 5.5 · effort medium) + Alethe + Elephant-Goldfish + Graphify 0.9.91 + JEV + Hook Thinking.
