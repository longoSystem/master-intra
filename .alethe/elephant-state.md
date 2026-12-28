# Elephant State — Invariantes do Projeto (Fullstack)

<!-- alethe:topologia:inicio -->
## Topologia & Stack Detectada
- **Estrutura:** Repositório único
- **Tecnologias:** TypeScript / Node.js / Vue 3
- **Validação Padrão:** `"C:/Users/longo.juliano/AppData/Local/Python/pythoncore-3.14-64/python.exe" .alethe/validate.py` → npx tsc --noEmit
- **Grafo Local:** Cache AST em `graphify-out/graph.json` (consulta via `.alethe/query_graph.py`).
- **Módulos:** `packages/contratos` (enums, Zod, `snake_case`), `master-intra-api` (`src/modulos/<modulo>/`, ports, DI em `src/composicao*.ts` → `ServicosAplicacao`), `master-intra-web`. Rotas, migrations e mapa de telas: READMEs.
- **Banco:** Prisma 6, nomes LAC-15, FKs `(empresa_id, x_id)`, RLS FORCE. Contexto só via `UnidadeTrabalho.executar(empresaId, op, {usuarioId?, escopoAmpliado?})`. `migrate diff` revisado + `migrate deploy`, nunca `migrate dev`. JSONB da Fase 2 validados por `definicoesFase2.ts`; fluxo publicado e certificado são imutáveis.
- **Auth:** contexto só do access JWT; refresh opaco rotativo (`mi_refresh`); sem permissão → 404; `GERENCIAR` cobre o módulo e `ADMIN_MODULO` só o seu (API e `auth.pode`); parâmetros `SEGURANCA` lidos em `ServicoAuth`.
- **Visibilidade:** só `ServicoVisibilidade`/`filtroSqlVisibilidadeConteudo` (lista, busca, contador, notificação). Ficha médica: titular ou concessão vigente, sem break-glass.
- **Fila e notificador:** `tarefas_fila` SKIP LOCKED (`WORKER_ENABLED`); notificar só pelo port `Notificador`, nunca o autor. Auditoria append-only na mesma transação.
- **Fase 2 (conteúdo):** módulos publicáveis estendem `comum/servicoPublicavel.ts`; fotos só via `ServicoFotos` (excluir mídia apaga o arquivo pela fila).
- **Fase 2 (operacional):** `composicaoFase2Operacional.ts`; disputa de reserva decidida pela constraint (→ `ErroConflito`); "vencida" é derivada; acesso a arquivo só pela cadeia `herda`; link expirado/alheio → 404.
- **Fase 2 (requisições/documentos/pessoas):** `composicaoFase2Pessoas.ts`; transições só por `Tramitador` (fluxo publicado é imutável); conclusão sai por `PublicadorEventosRequisicao` → `PublicadorWebhooks`; documento publicado e certificado são imutáveis (nova versão marca assinatura `DESATUALIZADA`); webhooks usam `TransporteWebhookHttps` (anti-SSRF DNS+IP) + HMAC-SHA256; API pública usa OAuth2 `client_credentials`, `LimitadorPorMinuto` e `Idempotency-Key`.
- **Fase 3 (banco/RLS):** 55 tabelas incrementais (`CHT`, `CAN`, `ENG`, `HOL`, `REC`, `HLP`, `BIB`, `AUD`, `EXT`) com `FORCE RLS`; `holerites` restrita a titular (`usuario_id = fn_usuario_atual()`) e RH (`HOL.GERAL.GERENCIAR.TODOS`), zero acesso a `ADMIN_GERAL`; `modulos_configuracao` suporta `unidade_id` opcional (`HLP` desligado por padrão).
- **Fase 3 (Wave 02 — CHT/CAN/ENG):** `composicaoFase3Comunicacao.ts`; chat WS em `/api/v1/chat/ws` (`@fastify/websocket`) + vídeo externo `https://` via port; canais com tracking HMAC sem open redirect e TV rejeitando privado/PII; engajamento com stories 24h, classificados 30d e limite de 5 reconhecimentos/mês.
- **Fase 3 (Wave 04 — HLP/BIB/AUD/EXT):** `composicaoFase3Operacional.ts`; HLP fail-closed (404 se flag desligada/ausente); BIB bloqueia empréstimo com atraso; AUD bloqueia autoauditoria e encerramento de NC pelo responsável; EXT bloqueia usuário externo em módulos internos com 404 via `VerificadorPermissao`/`guardas.ts`, `CaptchaVerifier` fail-closed em produção e denúncias anônimas sem sessão/IP.
- **Fase 3 (Wave 05 — Web CHT/CAN/ENG):** serviços `chat.ts`/`canais.ts`/`engajamento.ts`, store `stores/chat.ts`, `useChatTempoReal.ts` (WS + fallback polling), `usePlayerTvOffline.ts` (cache `localStorage` para `/tv/player/:token?`), `useStoriesViewer.ts` e visões em `src/visoes/{chat,canais,engajamento}/`.
- **Fase 3 (Wave 06 — Web HOL/REC/HLP/BIB/AUD):** serviços `holerites.ts`/`recrutamento.ts`/`helpdesk.ts`/`biblioteca.ts`/`auditoriaInterna.ts`, composables `useHolerites.ts`/`useQuadroRecrutamento.ts`/`useHelpDesk.ts`/`useBiblioteca.ts`/`useAuditoriaInterna.ts` e visões em `src/visoes/{holerites,recrutamento,helpdesk,biblioteca,auditoria-interna}/` (reautenticação efêmera em memória sem cache persistente, quadro operável por teclado, HLP fail-closed).
- **Fase 3 (Wave 07 — Web EXT/Público):** `clientePublico` (`withCredentials: false`, sem token), `auth.ehExterno` + guard redirecionando `EXTERNO` para `/extranet`, `servicos/extranet.ts`, `useExtranet.ts` e visões em `src/visoes/{extranet,publico,admin/extranet}/` + banner de denúncias em `InicioVisao.vue`.
- **Fase 3 (Wave 08 — Integração/Auditoria/Prontidão):** `integracaoFase3.test.ts` (CA-07, RLS holerite/chat, extranet, denúncia anônima, expiração); `BASES_LEGAIS_PADRAO` completo por módulo (RF-LGP-09); rate limit explícito em `/api/v1/publico/*`; matriz final no `README.md`.
- **Web:** HTTP só em `servicos/`, token em memória, guards por `meta`, textos em `i18n/pt-BR.ts`, tema `--cor-*`.
- **Testes:** fakes em `src/__testes__/memoria*.ts`; banco via `DATABASE_URL_TEST`.
## Regras Inegociáveis
1. **Tipagem & Contratos:** Zero uso de `any`; enums/constantes centralizados; rotas HTTP sem extensão e contratos (`props`, `emits`, DTOs) explicitamente tipados.
2. **Backend (Fastify + Prisma):** Validação explícita nos schemas do Fastify antes da camada de serviço; API retorna dados brutos limpos sem máscaras.
3. **Frontend (Vue 3 + TailwindCSS):** Novos componentes em `<script setup lang="ts">`; máscaras de formatação aplicadas exclusivamente na tela; UI/UX conforme a skill `gemini-frontend-design`.
4. **Integridade:** Preservar blocos comentados; nunca executar `npm run build:dev` ou `npm run build:homolog`.

## Últimos Commits (Auto-atualizado via Git Hook)
- 6098c2c: feat: Informação Fase 2: implementacao completa
- e9f2d9a: Fase 2: implementacao completa de produtividade e pessoas, migrations e grafo atualizado
