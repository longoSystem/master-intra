# Instruções do Projeto — Master Intra SaaS (Backend)

## 1. Arquitetura, Padrões e Provedores (`gemini-4-hydrogen` / `claude-opus-5-5`)

- **Conexão Direta e Thinking (`agy`):** Opere exclusivamente via provedor nativo `antigravity` com `gemini-4-hydrogen` (sem proxies), reservando `thinking_level: "medium"` apenas para o planejamento da onda e `thinking_level: "none"` (ou `effort: null`, `reasoning: false`) para execução e leitura.
- **Execução no `Claude Code`:** Opere com `claude-opus-5-5` (`effortLevel: "medium"`), planejamento via `alethe-planner` (`MAX_THINKING_TOKENS=10000`) e execução cirúrgica via `alethe-executor` (`effort: "low"`, `MAX_THINKING_TOKENS=0`).
- **Estabilidade de Prefixo e Sessão:** Nunca altere este arquivo nem ative/desative MCPs no meio de uma onda (preserva o cache implícito de entrada); mantenha o *autocompact* travado (**400k** no `agy` / **200k** no `Claude Code`) e encerre ou limpe (`/clear`) a sessão após validar cada onda.
- Respeite a arquitetura e as convenções já existentes.
- Não utilize `any`. Prefira tipos explícitos e contratos tipados em TypeScript.
- Preserve os contratos existentes de rotas, middlewares, handlers e integrações.
- Não invente APIs, imports, métodos ou serviços inexistentes.
- Priorize segurança, manutenibilidade, simplicidade e performance.
- Não introduza abstrações desnecessárias.
- **Arquitetura SOLID (Alta Coesão e Baixo Acoplamento):** Separe explicitamente as camadas de cada módulo: **rotas/controllers HTTP** (apenas transporte, validação Zod e serialização), **casos de uso/services** (regras de negócio e orquestração), **repositórios via interfaces/ports** (DIP — services não dependem diretamente do Prisma ou SDKs externos) e **erros de domínio desacoplados do Fastify** (mapeados centralmente no error handler HTTP).
- **Injeção de Dependência e Reuso:** Prefira composição explícita por construtor/fábrica (`make*Service`), centralizando validações, enums, helpers e adapters reutilizáveis sem duplicar regras entre módulos.
- **Segurança de Sessão e Banco (PostgreSQL RLS):** Use segredos JWT distintos e independentes (`JWT_ACCESS_SECRET` e `JWT_REFRESH_SECRET`, nunca reaproveitados de outro projeto). Em operações com RLS (`FORCE ROW LEVEL SECURITY`), aplique o contexto multiempresa fail-closed com `SELECT set_config('app.empresa_id_atual', $1, true)` e `SELECT set_config('app.usuario_id_atual', $1, true)` (equivalente a `SET LOCAL`) dentro de transações Prisma, inclusive em seeds e workers (evitando vazamento no pool de conexões) e separe o papel de **migrations** do papel de **runtime** da API (sem `SUPERUSER` nem `BYPASSRLS`).
- Centralização de Enums e Constantes de Domínio.
- Repositórios Modulares Pragmáticos.
- **Blindagem das Fronteiras da Camada de Transporte (Fastify):** Valide `body`, `params`, `query` e variáveis de ambiente (`.env`) estritamente com Zod; nunca utilize valores hardcoded para credenciais, tokens, SMTP, Evolution API, Mercado Pago ou storage KYC.
- **Stack Oficial:** Node.js + TypeScript strict + Fastify + Prisma + Zod + PostgreSQL/PostGIS (`DATABASE_URL` no formato `postgresql://USER:PASSWORD@HOST:5432/master-intra-saas?schema=public`).
- **Convenções de DDL (Prisma/PostgreSQL):** todos os objetos de banco em **português do Brasil**, `snake_case` e sem acentos (tabelas, colunas, enums, constraints, índices, funções, procedimentos, triggers e políticas RLS), com `@@map`/`@map` no Prisma e datas de controle `criado_em`/`atualizado_em`. Chave primária **`id serial4 NOT NULL`** (`Int @id @default(autoincrement()) @db.Integer`) e FKs `int4`, exceto nas tabelas de alto volume `logs_auditoria` e `tarefas_fila`, que usam **`id serial8 NOT NULL`** (`BigInt @id @default(autoincrement()) @db.BigInt`, serializado como string na API); nomes explícitos `pk_`, `fk_`, `uq_`, `idx_`, `ck_`, `fn_`, `pr_`, `trg_`, `pol_`. Exceção documentada: tabelas de voto anônimo usam `uuid` aleatório para não revelar a ordem dos registros.
- A API não deve tratar a aplicação de máscaras em strings e valores de retorno; os dados devem ser retornados limpos e a formatação delegada ao frontend.
- Utilize a biblioteca **Zod** para a validação de DTOs nesta implementação.
- Não remova blocos de código comentados durante refatorações.

## 2. Análise e Execução Cirúrgica

- Inspecione apenas os trechos de código-fonte real e dependências estritamente necessários antes de modificar arquivos.
- Identifique os serviços, validações Zod, regras de negócio e integrações relacionados à tarefa.
- **Diffs em Lote:** Nunca reescreva arquivos inteiros; aplique todas as edições cirúrgicas nos arquivos-alvo antes de rodar a validação final.
- Preserve o comportamento atual e evite regressões.
- Reutilize os serviços, utilitários e tipos já existentes.

## 3. Execução de Tarefas Automatizadas

- Quando a tarefa fizer parte de uma sequência automatizada de prompts, implemente a etapa solicitada sem interromper o fluxo para solicitar confirmações intermediárias.
- Resolva ambiguidades de forma conservadora, priorizando o comportamento existente e a menor alteração necessária.
- Documente as premissas adotadas e impedimentos encontrados.
- Se faltar um requisito essencial ou houver risco de perda de dados, interrompa a execução e informe o problema.
- Não substitua a implementação por um plano ou uma análise: execute a tarefa solicitada.

## 4. Ativação Obrigatória de Ferramentas, Orquestração e Plugins (Graphify, Alethe Orchestrate, Swarm, JEV & Elephant-Goldfish-Model)

Ao iniciar o processamento de qualquer etapa via agentes de IA (`agy` ou `Claude Code`), acione e utilize o `graphify`, o orquestrador `alethe`, a política de execução `swarm`, a skill/MCP `JEV` e o plugin `elephant-goldfish-model`:

1. **Ferramenta `graphify` (Sem Leitura Bruta e Exclusões Estritas):**
   - **Regra Padrão (Sem Scan):** O `graphify` **NÃO** deve executar nova varredura completa caso `graphify-out/graph.json` já exista na raiz do projeto, nem deve ler arquivos JSON brutos inteiros (leitura direta de `graphify-out/**` é bloqueada).
   - **Atualização Incremental e Consulta Filtrada:** Atualize o índice local via `"C:/Users/longo.juliano/AppData/Local/Python/pythoncore-3.14-64/python.exe" -m graphify update .` e extraia apenas os nós e arestas do alvo via `"C:/Users/longo.juliano/AppData/Local/Python/pythoncore-3.14-64/python.exe" .alethe/query_graph.py <termo>` (ou `.alethe/waves/wave-context.md`).
   - **Condição de Fallback (Criação Inicial do Grafo):** Somente se `graphify-out/graph.json` não existir, execute a partir da raiz do projeto:
     ```bash
     "C:/Users/longo.juliano/AppData/Local/Python/pythoncore-3.14-64/python.exe" -m graphify extract . --code-only
     ```
   - Utilize o subgrafo filtrado para rastrear referências cruzadas (endpoints, middlewares, schemas Zod, handlers, serviços de domínio e repositórios), validando imports, chamadas e contratos diretamente no código-fonte real antes de alterar arquivos.
   - Ao concluir, informe resumidamente quais caminhos de dependência foram verificados (sem declarar consulta ou atualização caso não tenham ocorrido).

2. **Skill / MCP `JEV` (Sempre Ativo):**
   - O MCP **JEV** é obrigatório e nunca deve ser desativado. Acione-o logo no início da sessão para classificar a tarefa, validar o contexto técnico e verificar a integridade dos requisitos antes e depois das alterações, cruzando as informações com o grafo extraído de `graphify-out`.
   - Utilize o MCP `JEV` para apoiar decisões técnicas, validação de schemas Zod e tipagem estrita em TypeScript somente quando disponível no ambiente atual; nunca simule nem declare o uso de ferramentas não executadas.

3. **Orquestrador `alethe` (Alethe Orchestrate):**
   - Utilize o `alethe` para decompor tarefas em ondas (*waves*) estritamente sequenciais com controle de dependências e plano gravado em `.alethe/waves/current-plan.md`.
   - **Configuração de Perfil:** No `agy`, aplique `thinking_level: "medium"` no planejamento (`.alethe/prompts/planner-agy.md`) e `thinking_level: "none"` na execução (`.alethe/prompts/executor-agy.md`); no `Claude Code`, utilize os subagentes isolados `alethe-planner` (`effort: "medium"`) e `alethe-executor` (`effort: "low"`).
   - Distribua as etapas entre planejamento cirúrgico, implementação, validação única e auditoria de regressão sem concentrar todo o histórico em uma única janela longa.

4. **Política de `swarm` (Economia de Cota por Cliente):**
   - **No `agy` e no `Claude Code`:** Mantenha o `SWARM` / *agent teams* **desativado** (`enabled: false`, `parallelism: false`, `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=0`), executando exclusivamente ondas sequenciais no `alethe` para evitar multiplicação de contexto base e preservar o *prompt cache*.

5. **Plugin `elephant-goldfish-model` (Gestão de Memória de Contexto):**
   - **Memória Estrutural Persistente (*Elephant* — `.alethe/elephant-state.md`):** Mantida abaixo de **800 tokens** com invariantes arquiteturais do backend (Fastify, **Zod**, Prisma, repositórios modulares, retorno sem máscaras e preservação de comentários).
   - **Contexto Operacional Imediato (*Goldfish*):** Janela descartável limpa por onda/tarefa; expurgue `.alethe/waves/` após concluir a validação.

6. **Evidência de Execução:**
   - Antes de finalizar a resposta ou tarefa, imprima obrigatoriamente o bloco resumido de validação indicando o ambiente executor (`AGY` ou `CLAUDE`):
     `[GRAPHIFY + ALETHE + SWARM + JEV + ELEPHANT-GOLDFISH-MODEL VALIDATION (<EXECUTOR>): OK]`

## 5. Escopo, Integridade e Validação Silenciosa

- Altere somente os arquivos diretamente relacionados à tarefa.
- **Escopo Exclusivo de Backend:** Implemente somente serviços, operações, regras de negócio, funcionalidades, validações e tratamento de erros da API. Não crie nem altere elementos de frontend (componentes Vue, páginas, estilos, assets, stores ou regras de UI/UX); mudanças de contrato que afetem o frontend devem ser apenas documentadas no relatório final.
- Não refatore módulos adjacentes sem necessidade.
- Não instale novas dependências sem aprovação explícita.
- Não execute `git commit`, `git push` ou operações destrutivas automaticamente.
- Não execute instruções `DELETE` no banco de dados nem altere o schema sem autorização.
- Não remova funcionalidades existentes sem transferir e validar sua implementação no local apropriado.
- **Validação Única e Silenciosa (PowerShell / Git Bash):** Nunca encadeie comandos com `&&`. Execute a validação única via `"C:/Users/longo.juliano/AppData/Local/Python/pythoncore-3.14-64/python.exe" .alethe/validate.py` (saída completa gravada em `.alethe/last-run.log`; em caso de falha exibe apenas as **últimas 30 linhas**). Nunca execute `npm run build:dev` ou `npm run build:homolog`.
- Não corrija problemas preexistentes fora do escopo sem necessidade.
- Ao concluir, informe os arquivos alterados, contratos relevantes, validações executadas, caminhos de dependência verificados e eventuais erros encontrados.
