# Diretrizes Globais — Antigravity CLI (Engenharia de Contexto Fullstack)

## 1. Provedor Nativo e Roteamento Assimétrico (`gemini-4-hydrogen`)
- **Conexão Direta:** Opere exclusivamente via provedor nativo `antigravity` com `gemini-4-hydrogen`, sem proxies intermediários.
- **Níveis de Thinking por Papel (Automático via Hook `BeforeAgent`/`AfterAgent`):**
  - `thinking_level: "medium"` — Restrito ao **Planner** (eleve para `high` apenas se uma onda falhar 2 vezes).
  - `thinking_level: "none"` — Ativado automaticamente pelo hook `.gemini/hooks/route_thinking.py` ao aprovar o plano para o **Executor** (zero *thinking tokens* em diff e validação).
- **Cache Implícito de Prefixo:** Nunca altere este arquivo nem ative/desative MCPs no meio de uma onda para preservar o reaproveitamento do cache de entrada.
- **Teto de Sessão:** Mantenha o *autocompact* travado em **400k tokens** e encerre a sessão imediatamente após validar cada onda.

## 2. Orquestração Sequencial (`Alethe`) e Memória Dual (`Elephant-Goldfish`)
- **Ondas Lineares:** Execute todas as entregas sequencialmente via **Alethe Orchestrator** (`SWARM` e `.hive/` desativados) ou via workflow `/onda`.
- **Camada Elephant (`.alethe/elephant-state.md`):** Máximo de **800 tokens** com invariantes técnicas. Atualizada determinísticamente via hook git após cada commit.
- **Camada Goldfish (Janela Descartável):** Cada execução inicia com contexto limpo contendo apenas `.alethe/elephant-state.md`, o subgrafo filtrado e `.alethe/waves/current-plan.md`.

## 3. Descoberta Estrutural (`Graphify` v0.9.91) e Triagem (`JEV`)
- **Proibido ler `graphify-out` bruto:** Consulte apenas o subgrafo do alvo via `"C:/Users/longo.juliano/AppData/Local/Python/pythoncore-3.14-64/python.exe" .alethe/query_graph.py <termo>`.
- **Atualização Sem LLM (AST Local):**
  - Atualização incremental: `"C:/Users/longo.juliano/AppData/Local/Python/pythoncore-3.14-64/python.exe" -m graphify update .`
  - Criação inicial (se `graphify-out/graph.json` não existir): `"C:/Users/longo.juliano/AppData/Local/Python/pythoncore-3.14-64/python.exe" -m graphify extract . --code-only`
- **Exclusões Obrigatórias (`.graphifyignore`):** Ignore sempre `node_modules`, `dist`, `logs`, `.git` e `.quasar`.
- **Triagem JEV (Sempre Ativo):** O MCP **JEV** é obrigatório e nunca deve ser desativado; utilize-o para classificar intenção e escopo antes de expandir análises.

## 4. Higiene de Edição e Terminal (Windows / PowerShell)
- **Compatibilidade PowerShell:** Nunca encadeie comandos usando `&&` (use `;` ou comandos separados).
- **Diffs Cirúrgicos:** Proibida reescrita completa de arquivos existentes; edite apenas blocos mínimos e agrupe todas as edições antes de validar.
- **Validação Única e Silenciosa:** Execute `"C:/Users/longo.juliano/AppData/Local/Python/pythoncore-3.14-64/python.exe" .alethe/validate.py` (saída completa gravada em `.alethe/last-run.log`; em caso de falha exibe apenas as **últimas 30 linhas**).
- **Padrões Fullstack (Backend + Frontend):** TypeScript strict (proibido `any`), rotas sem extensão, validação explícita com Zod na validação de DTOs no Fastify com retorno de dados limpos sem máscaras; Vue 3 (`<script setup lang="ts">`), Composition API, Tailwind CSS, máscaras visuais exclusivas no frontend e regras de UI/UX da skill `gemini-frontend-design` em telas e componentes.

<!-- AUTO-CONTEXT-ENGINEERING-TRIGGER -->
## 5. Gatilho Automático de Engenharia de Contexto (Prompt Natural no `agy`)

Para **toda** solicitação recebida diretamente no chat do `agy` (sem exigir comandos especiais como `/onda`), execute automaticamente este pipeline antes de responder ou alterar código:

1. **Triagem & Memória Elephant:** Acione o MCP **JEV** para classificar a intenção e leia `.alethe/elephant-state.md` para carregar as invariantes do projeto.
- **Guias de Domínio do Repositório:** `SKILL-BACKEND.md`, `SKILL-FRONTEND.md` — leia apenas a seção relevante à camada alterada.
2. **Pré-Filtragem Estrutural (`Graphify` AST + Busca Exata de Schema/SQL):**
   - Atualize o índice AST local sem tokens de LLM: `"C:/Users/longo.juliano/AppData/Local/Python/pythoncore-3.14-64/python.exe" -m graphify update .` (ou `"C:/Users/longo.juliano/AppData/Local/Python/pythoncore-3.14-64/python.exe" -m graphify extract . --code-only` se `graphify-out/graph.json` não existir).
   - Consulte os símbolos, tabelas ou módulos envolvidos via `"C:/Users/longo.juliano/AppData/Local/Python/pythoncore-3.14-64/python.exe" .alethe/query_graph.py <termo>` sem ler arquivos JSON brutos de `graphify-out`.
   - Quando a tarefa envolver nomes de tabelas de banco de dados, schemas Prisma ou SQL bruto, complemente a consulta AST com uma busca textual pontual pela string exata ignorando `node_modules`, `dist`, `logs`, `.git`, `.quasar`, `graphify-out` e `.alethe`.
3. **Planejamento Cirúrgico (`.alethe/waves/current-plan.md`):**
   - Inspecione apenas os trechos indispensáveis dos arquivos reais impactados (e o contrato da entidade substituta, se houver) e grave o plano completo (arquivos, linhas e preview dos diffs) em `.alethe/waves/current-plan.md`.
4. **Regra de Aprovação vs. Execução Imediata:**
   - **Se o usuário pedir um plano e/ou solicitar aprovação explícita** (ex.: *"mostre o plano completo"*, *"aguarde a minha aprovação"*): exiba o plano completo no chat e **PARE imediatamente sem editar arquivos nem rodar comandos de modificação**.
   - **Se o usuário solicitar execução direta** (ou após aprovar o plano, quando o hook `.gemini/hooks/route_thinking.py` alterna `thinkingLevel` para `none`): aplique os diffs cirúrgicos em lote sem reanalisar o repositório, valide com `"C:/Users/longo.juliano/AppData/Local/Python/pythoncore-3.14-64/python.exe" .alethe/validate.py` (lendo apenas as últimas 30 linhas em caso de falha), expurgue `.alethe/waves/` e imprima `[GRAPHIFY + ALETHE + SWARM + JEV + ELEPHANT-GOLDFISH-MODEL VALIDATION (AGY): OK]`.
