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

## Automações

O roteiro de entrega por ondas está em [`automacao_wave/`](automacao_wave/) (`01_mvp_inicial`, `02_fase2_produtividade_pessoas`, `03_fase3_expansao`).
