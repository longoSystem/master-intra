# MasterIntra

Intranet corporativa **SaaS multiempresa** (matriz + filiais por empresa), construída como **monólito modular**.

## Arquitetura

| Camada | Pasta | Stack |
|---|---|---|
| Contratos compartilhados | `packages/contratos` (`@master-intra/contratos`) | TypeScript strict + Zod (enums, DTOs, paginação, envelope de erro) |
| API | `master-intra-api/` | Node.js 20+, Fastify 5, Prisma, Zod, PostgreSQL |
| Web | `master-intra-web/` | Vue 3 (`<script setup lang="ts">`), Vite, Tailwind CSS, Pinia |

Princípios:

- **API** em `/api/v1` (rotas sem extensão), JSON em `snake_case`, datas ISO 8601 UTC, dados **sem máscaras**; documentação OpenAPI em `/api/v1/docs`.
- **SOLID no backend:** rotas/controllers (transporte + validação Zod) → casos de uso/services (regras) → repositórios via *ports* (DIP); erros de domínio sem dependência do Fastify, mapeados em `compartilhado/http/tratadorErros.ts`.
- **Máscaras** (CPF, telefone, datas) existem só no frontend.
- **Segurança:** helmet + HSTS, rate limit global, CORS por allowlist, logs estruturados com redação de dados sensíveis, cifra AES-256-GCM para campos sensíveis e HMAC com pepper para buscas por igualdade.

## Pré-requisitos

- Node.js 20+ e npm 10+
- PostgreSQL 12 local em `localhost:5432` com o banco `"master-intra-saas"` (ou o PostgreSQL 16 opcional do `docker-compose.yml`, porta `5433`)
- Docker (opcional) para Mailpit/PostgreSQL de desenvolvimento

## Setup

```bash
npm install            # instala todos os workspaces
npm run gerar:env      # cria/completa o .env local (segredos aleatórios, nunca exibidos)
# preencha manualmente as senhas indicadas pelo script (DATABASE_URL, DATABASE_MIGRATION_URL, SEED_TEST_PASSWORD)
npm run dev:api        # API em http://localhost:3333 (saúde: GET /api/v1/saude)
npm run dev:web        # Web em http://localhost:5173 (proxy /api → 3333)
```

O passo a passo completo, com banco e seeds, está no [Runbook](#runbook).

Serviços opcionais:

```bash
docker compose --profile dev-mail up -d   # Mailpit: UI 8025, SMTP 1025
docker compose --profile db up -d         # PostgreSQL 16 na porta 5433
```

Scripts da raiz: `dev:api`, `dev:web`, `build`, `typecheck`, `test`, `gerar:env`.

## Estrutura de pastas

```
master-intra/
├── packages/contratos/        # enums.ts, comum.ts, index.ts
├── master-intra-api/
│   └── src/
│       ├── config/            # ambiente.ts (validação estrita do .env)
│       ├── compartilhado/     # erros/, ports/, utilitarios/, http/
│       ├── modulos/           # um diretório por módulo da Fase 1
│       ├── aplicacao.ts       # plugins e registro de módulos
│       └── servidor.ts        # bootstrap + encerramento gracioso
├── master-intra-web/
│   └── src/                   # componentes/, composables/, servicos/, stores/, roteador/, i18n/, visoes/ ...
├── scripts/gerar-env-local.mjs
├── planejamento/              # requisitos e planejamento
└── automacao_wave/            # automações por fase
```

## Runbook

Todos os comandos partem da raiz. No PowerShell, use um comando por linha ou separe com `;`.

### 1. Papéis do banco (uma vez por banco, feito pelo DBA)

```bash
psql -h <host> -U <usuario_dba> -d <banco> -v senha_migration='<definida-pelo-dba>' -v senha_runtime='<definida-pelo-dba>' -f master-intra-api/prisma/sql/00_papeis_e_permissoes.sql
```

Cria `master_intra_migrator` (migrations e seeds) e `master_intra_app` (runtime, sujeito ao RLS). Depois, preencha `DATABASE_MIGRATION_URL` e `DATABASE_URL` no `.env` da raiz.

### 2. Migrations

```bash
npm run prisma:status --prefix master-intra-api
npm run prisma:migrate --prefix master-intra-api
```

Nunca use `prisma migrate dev`. Os motivos e a lista de objetos mantidos só em SQL estão em [`master-intra-api/README.md`](master-intra-api/README.md).

### 3. Seeds

```bash
npm run seed --prefix master-intra-api
npm run seed --prefix master-intra-api -- --empresa-slug=minha-empresa --empresa-nome="Minha Empresa" --limite-unidades=5
npm run seed:test --prefix master-intra-api
```

O `seed` é idempotente e serve a qualquer ambiente. O `seed:test` é só para banco local: contas, cenários e salvaguardas estão em [`MASSA_TESTES_RESUMO.md`](automacao_wave/01_mvp_inicial/MASSA_TESTES_RESUMO.md).

### 4. Execução em desenvolvimento

| Serviço | Comando | Endereço |
|---|---|---|
| API | `npm run dev:api` | `http://localhost:3333/api/v1/saude` |
| Web | `npm run dev:web` | `http://localhost:5173` |
| OpenAPI | com a API no ar | `http://localhost:3333/api/v1/docs` |

No Windows, pare a API antes de `npm run build --prefix master-intra-api`: o processo prende a DLL do Prisma e o build falha com `EPERM`.

### 5. Testes e validação

```bash
npm run build --prefix packages/contratos
npx --prefix master-intra-api prisma validate
npm run build --prefix master-intra-api
npm test --prefix master-intra-api
npm run typecheck --prefix master-intra-web
npm run build --prefix master-intra-web
npm test --prefix master-intra-web
```

### Testes de integração

Os testes de `master-intra-api/src/modulos/integracaoBanco.test.ts`, `integracaoOperacional.test.ts`, `integracaoFase2.test.ts` e `integracaoFase3.test.ts` usam um PostgreSQL real, apontado por `DATABASE_URL_TEST` (variável de ambiente ou `.env` da raiz). Sem ela, são ignorados com aviso e o restante da suíte roda normalmente.

1. Crie um banco **só para testes**, por exemplo `master-intra-teste`, e rode nele os passos 1 e 2 e o `seed` do passo 3.
2. Defina `DATABASE_URL_TEST` com a conexão do papel `master_intra_app` nesse banco.
3. Rode `npm test --prefix master-intra-api`.

Os testes se recusam a rodar no banco de desenvolvimento `master-intra-saas`, com superusuário, com papel BYPASSRLS ou sem os catálogos do `seed`. Cada execução cria empresas próprias e não apaga nada; recrie o banco de testes quando quiser limpá-lo.

O isolamento também pode ser conferido em SQL, com o papel de runtime: `master-intra-api/prisma/sql/99_teste_isolamento_rls.sql` (termina em ROLLBACK).

### 6. Antes de publicar

- Defina `TRUST_PROXY` quando houver proxy reverso. Sem isso, todos os acessos contam como um único IP nos limites de abuso.
- Os limites são por IP: 10 tentativas por minuto no login e 300 requisições por minuto no geral. Um escritório inteiro atrás do mesmo IP divide essas cotas.
- O servidor que publica o frontend precisa enviar os próprios cabeçalhos (CSP, HSTS, `nosniff`). Os da API não cobrem o HTML estático.
- Ligue o antivírus (`ANTIVIRUS_DRIVER=clamav` com `CLAMAV_HOST` e `CLAMAV_PORT`). O padrão é sem antivírus (`none`).
- Mantenha o worker da fila ligado (`WORKER_ENABLED=true`, `WORKER_INTERVAL_MS=30000`) para processar envio de e-mails, processamento/remoção de fotos (`sharp` remove EXIF), entrega de webhooks e rotinas agendadas.

### 7. Módulos por fase, jobs e integrações externas

- **Módulos entregues na Fase 1:** Padrões comuns (`GER`), Autenticação e acesso (`AUT`), Página inicial (`INI`), Notificações (`NOT`), Meu Perfil (`PER`), Estrutura organizacional (`EST`), Administração (`ADM`), LGPD e privacidade (`LGP`), Avisos (`AVI`), Comunicados (`COM`), Contatos e Ramais (`CTT`), Enquetes e Quiz (`ENQ`), Institucional (`INS`), Notícias (`NTC`), Softwares (`SOF`), Social (`SOC`), Aniversariantes (`ANI`) e Banners (`CAN-01`).
- **Módulos entregues na Fase 2:** Eventos e Sorteios (`eventos`), Galerias de fotos e vídeos (`galerias`), Requisições e Construtor de Fluxos (`requisicoes`), Reservas de recursos (`reservas`), Agenda compartilhada e feriados (`agenda`), Banco de Ideias (`ideias`), Base de Conhecimento (`conhecimento`), Capacitação e Certificados (`capacitacao`), Tarefas e Kanban (`tarefas`), Arquivos com permissões herdadas e lixeira (`arquivos`), Documentos para assinatura (`documentos`), Campanhas e Automações (`campanhas`), Indicadores gerenciais (`indicadores`) e API Pública + Webhooks (`integracoes`).
- **Módulos entregues na Fase 3:** Chat e Reuniões Online (`chat`), Canais Editoriais — blog, hotsite, newsletter e TV corporativa (`canais`), Engajamento — stories, reconhecimento, classificados e comunidades (`engajamento`), Holerite Online (`holerites`), Recrutamento e Seleção (`recrutamento`), Help Desk (`helpdesk`, desligado por padrão), Biblioteca (`biblioteca`), Auditoria Interna (`auditoria-interna`) e Extranet + Canal de Denúncias (`extranet`).
- **Jobs agendados e fila (`tarefas_fila`):** processados pelo worker interno quando `WORKER_ENABLED=true`, com `SKIP LOCKED` entre instâncias:
  - **Fase 1:** envio de e-mails com backoff (`notificacoes`), resumo diário, expurgo de notificações (12 meses), descarte/guarda LGPD (5 anos), lembretes de comunicados e aniversariantes/tempo de casa.
  - **Fase 2:** processamento de fotos (EXIF/miniaturas) e exclusão assíncrona (`arquivo.remover`), reconciliação de reservas, escalonamento de requisições, expurgo da lixeira (30 dias), vencimento de capacitação/base de conhecimento, campanhas automáticas e entrega de webhooks (`1, 5, 30, 120, 720` min).
  - **Fase 3:** encerramento automático de chamados do Help Desk (`helpdesk`), avisos de devolução da Biblioteca (`biblioteca`), expiração de convites/acessos externos (`extranet`) e descarte de currículos externos após 12 meses (`recrutamento`).
- **Integrações externas:**
  - **E-mail (SMTP / Mailpit):** `nodemailer` configurado via `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`.
  - **OIDC (Login único):** opcional via `OIDC_ENABLED`, `OIDC_ISSUER_URL`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, `OIDC_REDIRECT_URI`.
  - **Antivírus:** opcional via `ANTIVIRUS_DRIVER=clamav` (`CLAMAV_HOST`, `CLAMAV_PORT`); padrão `none`.
  - **Vídeo / Reuniões online:** port desacoplado aceitando links externos `https://` validados para reuniões e mídias incorporadas.
  - **Provedor anti-bot (Captcha):** `CaptchaVerifier` fail-closed em produção nas rotas públicas de extranet/denúncias/vagas, com validação local anti-automação (honeypot + tempo mínimo) no frontend.
- **Webhooks e API pública (`/api/v1/integracoes`):**
  - Autenticação OAuth 2.0 `client_credentials` (`POST /oauth/token`, limite de 30 req/min por IP; segredos cifrados com AES-256-GCM e `Idempotency-Key` nas escritas).
  - Rate limit por credencial configurável via `limite_por_minuto` (`LimitadorPorMinuto` → `429` com `Retry-After`).
  - Webhooks exigem HTTPS, bloqueiam IPs privados/reservados e DNS rebinding (`TransporteWebhookHttps`), e assinam o payload com `HMAC-SHA256` (`v1=<hex>` de `<timestamp>.<corpo>`). Hosts internos de homologação podem ser liberados explicitamente em `WEBHOOK_HOSTS_INTERNOS`.

## Verificação manual: 360 px e teclado (RNF-USA-01, RNF-USA-04)

Feita em 24/12/2026 com Chromium sem interface, a 360 × 740, sobre o seed de teste. O login e o aceite dos termos foram feitos só pelo teclado.

| Conta | Telas conferidas |
|---|---|
| `colaborador` | 14: início, perfil, comunicados, avisos, notícias, institucional, linha do tempo, aniversariantes, enquetes, contatos, agenda, softwares, estrutura e meu cargo |
| `admin.geral` | 12: administração (inclui usuários, importação e segurança), estrutura, banners, agenda externa e configurações de softwares |
| `comunicacao` | 11: criação e gestão de comunicados, avisos, notícias e enquetes |
| `dpo` | 5: privacidade |
| `admin.modulo` | 4: gestão de notícias abre; criação de enquete é negada |

- Nenhuma dessas telas tem rolagem horizontal, controle sem nome acessível ou erro HTTP.
- Link "Pular para o conteúdo", foco visível, foco preso na janela de pendências e fechamento por Esc funcionam.
- Corrigido nesta verificação: o login media 405 px, o perfil media 756 px e a página inicial abria um cartão de login vazio.
- Falta: a página "não encontrado" não tem `h1`. Não houve teste com leitor de tela nem auditoria WCAG 2.2 AA completa.

## Matriz Final de Rastreabilidade (Fases 1, 2 e 3 — Seção 12.1)

**Entregue** quer dizer implementado e localizado no código, com testes automatizados nas regras principais; não houve homologação presencial pelo usuário. Todo requisito que não aparece em "Parcial ou pendente" está entregue.

| Módulo | Fase | Requisitos | Situação / Parcial ou pendente |
|---|:-:|---|---|
| Geral | 1 | RF-GER-01 a 19 | Entregue (parcial: 09) |
| Autenticação | 1 | RF-AUT-01 a 10 | Entregue (parcial: 03, 04) |
| Página inicial | 1 | RF-INI-01 a 12 | Entregue (parcial: 12) |
| Notificações | 1 | RF-NOT-01 a 09 | Entregue (parcial: 05) |
| Perfil | 1 | RF-PER-01 a 17 | Entregue (parcial: 12) |
| Estrutura | 1 | RF-EST-01 a 08 | Entregue |
| Administração | 1 | RF-ADM-01 a 12 | Entregue (parcial: 08, 11) |
| LGPD | 1 | RF-LGP-01 a 11 | Entregue (registro de tratamentos por módulo completo — RF-LGP-09) |
| Avisos | 1 | RF-AVI-01 a 08 | Entregue |
| Comunicados | 1 | RF-COM-01 a 20 | Entregue |
| Contatos | 1 | RF-CTT-01 a 10 | Entregue |
| Enquetes | 1 | RF-ENQ-01 a 11 | Entregue |
| Institucional | 1 | RF-INS-01 a 08 | Entregue (parcial: 06, 08) |
| Notícias | 1 | RF-NTC-01 a 10 | Entregue |
| Softwares | 1 | RF-SOF-01 a 08 | Entregue |
| Social | 1 | RF-SOC-01 a 12 | Entregue |
| Aniversariantes | 1 | RF-ANI-01 a 07 | Entregue |
| Canais (Banners) | 1 | RF-CAN-01 | Entregue |
| Eventos e sorteios | 2 | RF-EVE-01 a 12 | Entregue |
| Galerias | 2 | RF-GAL-01 a 10 | Entregue |
| Requisições e fluxos | 2 | RF-REQ-01 a 23 | Entregue |
| Reservas | 2 | RF-RES-01 a 11 | Entregue |
| Agenda | 2 | RF-AGE-01 a 07 | Entregue |
| Ideias | 2 | RF-IDE-01 a 09 | Entregue |
| Base de conhecimento | 2 | RF-BAS-01 a 18 | Entregue |
| Capacitação | 2 | RF-CAP-01 a 13 | Entregue |
| Tarefas | 2 | RF-TAR-01 a 11 | Entregue |
| Arquivos | 2 | RF-ARQ-01 a 09 | Entregue |
| Documentos | 2 | RF-DOC-01 a 08 | Entregue |
| Campanhas | 2 | RF-CPA-01 a 07 | Entregue |
| Indicadores | 2 | RF-IND-01 a 08 | Entregue |
| API pública e webhooks | 2 | RF-API-01 a 10 | Entregue |
| Chat e reuniões online | 3 | RF-CHT-01 a 08 | Entregue |
| Canais editoriais e TV | 3 | RF-CAN-02 a 08 | Entregue |
| Engajamento | 3 | RF-ENG-01 a 08 | Entregue |
| Holerite Online | 3 | RF-HOL-01 a 07 | Entregue |
| Recrutamento e Seleção | 3 | RF-REC-01 a 09 | Entregue |
| Help Desk | 3 | RF-HLP-01 a 07 | Entregue (desligado por padrão; fail-closed) |
| Biblioteca | 3 | RF-BIB-01 a 06 | Entregue |
| Auditoria Interna | 3 | RF-AUD-01 a 06 | Entregue |
| Extranet e Denúncias | 3 | RF-EXT-01 a 08 | Entregue |

### Parcial ou pendente (com justificativa)

| ID | O que existe | O que falta e justificativa |
|---|---|---|
| RF-GER-09 | Exportação de auditoria, contatos externos, enquetes e dados do titular | Exportar as demais listagens gerenciais (priorizadas as exportações com exigência legal/gerencial imediata) |
| RF-AUT-03 | Login único por OIDC, opcional | Sincronização automática com o Active Directory (depende de conector LDAP/SCIM dedicado do cliente) |
| RF-AUT-04 | Ativação e login com segundo fator na API; a tela de login pede o código | Tela para o usuário ativar o segundo fator e exigência por perfil |
| RF-INI-12 | Links do aplicativo configuráveis na API | Exibição na web (aguarda publicação do aplicativo móvel) |
| RF-NOT-05 | Ponto de extensão para push | Envio real depende do aplicativo móvel (FCM/APNs) |
| RF-PER-12 | Busca de talentos e campanha de atualização na API | Tela dedicada para o RH |
| RF-ADM-08 | Sessão, tamanho e validade da senha e bloqueio valem no login | "Exigir segundo fator" fica desabilitado até existir a tela de ativação |
| RF-ADM-11 | Painéis de feriados, modelos de mensagem e servidor de e-mail salvam os dados | Os e-mails saem pelo SMTP das variáveis de ambiente, com texto fixo |
| RF-INS-06 | Políticas e documentos | Organograma e calendário só como documento anexado |
| RF-INS-08 | Lista de unidades com endereço | Mapa interativo (depende de chave/provedor de mapas) |
| RNF-SEG-04 | Sanitização do HTML na API e dependências atualizadas (nenhum alerta crítico) | O `npm audit` ainda aponta alertas de dependências transitivas |
| RNF-SEG-07 | Checagem pelo conteúdo real e download autenticado; ClamAV opcional | Servir anexos em domínio separado (infraestrutura de proxy/CDN) |
| RNF-USA-01 | Verificação de teclado e nomes acessíveis acima | Auditoria WCAG 2.2 AA completa com leitor de tela |
| RNF-MAN-02 | Suítes unitárias de API e Web verdes + integração com PostgreSQL (`DATABASE_URL_TEST`) | `@vitest/coverage-v8` não está instalado no workspace para medir o percentual exato frente à meta de 80% sem adicionar dependências; E2E completo em navegador |
| RNF-MAN-05 | OpenAPI e READMEs | Manual do usuário por módulo |
| RNF-OBS-02 | `GET /api/v1/saude` e logs estruturados sem PII | Métricas Prometheus/OpenTelemetry e alertas externos |

### Critérios de aceite

| ID | Situação | Evidência |
|---|---|---|
| CA-01, CA-04, CA-05, CA-08 | Atendidos | `integracaoBanco.test.ts` e cenários do seed de teste |
| CA-02, CA-03, CA-06 | Atendidos | `integracaoOperacional.test.ts`, `integracaoFase2.test.ts`, `wave11Fase2.test.ts` e cenários do seed de teste |
| CA-07 | Atendido | `rotasWave03Fase3.test.ts`, `integracaoFase3.test.ts` e `wave06Fase3.test.ts` |

**Risco residual do voto anônimo (CA-05):** a API e o papel de runtime não conseguem ligar voto e pessoa. Quem tiver acesso de superusuário aos arquivos do PostgreSQL (WAL, linhas mortas) pode tentar inferir a ordem dos votos, e o primeiro voto de uma pesquisa é dedutível por quem acompanha o resultado naquele momento.

## Mapa do frontend

- **Frontend base (Wave 08):** HTTP só em `master-intra-web/src/servicos/` (`clienteHttp` com refresh single-flight; token só em memória), estado Pinia (`auth`/`empresa`/`layout`/`notificacoes`/`toast`), componentes em `src/componentes/{base,layout}`; telas usam `LayoutModulo`; guards em `roteador/index.ts` via `meta.{publica,etapaObrigatoria,permissao}` (sem permissão → mesma tela de não encontrado); tema runtime via `utils/tema.ts` (vars `--cor-*`).
- **Telas Wave 09:** rotas `/perfil[/:usuarioId[/ficha-medica]]` (PER), `/privacidade` (LGP VISUALIZAR|GERENCIAR), `/admin/:secao?` (seções por `secoesPermitidas`), `/admin/usuarios/{novo,importar,:id}` (ADM GERENCIAR), `/estrutura/:aba?` (EST) e `/estrutura/meu-cargo`; `meta.permissao.acao` aceita lista; 404 da API → `sem-acesso`; cadastros de estrutura via `useCadastroEstrutura`.
- **Telas Wave 10:** serviços `servicos/{comunicados,avisos,noticias,institucional,banners}.ts`; listas paginadas via `composables/useListaPaginada`; rotas `/comunicados/:caixa?` (+`novo`, `:id`, `:id/editar`, `configuracoes`), `/avisos` (+`gestao`, AVI CRIAR), `/noticias` (+`gestao`, `nova`, `:id`, `:id/editar`, `configuracoes`), `/institucional/:aba?` (edição INS GERENCIAR), `/banners` (CAN GERENCIAR); regras de comunicado em `visoes/comunicados/regrasComunicado.ts` (cópia oculta só com `alcance !== null`); detalhe de aviso nunca vista (só botão Vistar).
- **Telas Wave 11:** serviços `servicos/{social,aniversariantes,enquetes,contatos,softwares}.ts`; rotas `/linha-do-tempo/:aba?`, `/aniversariantes/:aba?`, `/enquetes` (+`nova`, `:id`, `:id/editar`), `/contatos` (+`agenda`, `agenda/novo`, `agenda/:id/editar`, CTT GERENCIAR), `/softwares` (+`configuracoes`, SOF GERENCIAR); feed só via `composables/useFeed` + `visoes/social/LinhaTempo.vue` (início, perfil e tela própria); favoritos do menu em `stores/softwaresFavoritos`; resultado segmentado só por `podeExibirSegmentado`; duplicidade de contato checada antes de salvar em `regrasContato.ts`.

## Automações

O roteiro de entrega por ondas está em [`automacao_wave/`](automacao_wave/) (`01_mvp_inicial`, `02_fase2_produtividade_pessoas`, `03_fase3_expansao`).
