# Alethe Economy — Claude Code (Opus 5.5 · effort medium · Fullstack)

## 1. Orçamento de contexto e roteamento assimétrico
- Contexto fixo = este arquivo + `.alethe/elephant-state.md`. Não importe outros arquivos aqui.
- **Roteamento Automático (`UserPromptSubmit` + `Stop`):**
  - Planejamento: `MAX_THINKING_TOKENS=10000` (`effort: medium`) para mapear dependências e gravar `.alethe/waves/current-plan.md`.
  - Execução: hook `.claude/hooks/route_thinking.py` zera `MAX_THINKING_TOKENS=0` ao detectar aprovação e aciona o subagente `alethe-executor` (`effort: low`, `omitClaudeMd: true`).
- Alterações de código: funciona tanto por **prompt natural** quanto via `/wave <tarefa>` ou `/onda <tarefa>` (Planner → Executor, sequencial). Uma onda por sessão; depois `/clear`.
- Não troque de modelo nem ligue/desligue MCP no meio de uma onda (preserva o *prompt cache*).
- Sem SWARM: no máximo 1 subagente por vez; agent teams desativado.

## 2. Descoberta Estrutural (`Graphify` v0.9.91) e Triagem (`JEV`)
- Nunca leia `graphify-out/` bruto nem varra diretórios: `"C:/Users/longo.juliano/AppData/Local/Python/pythoncore-3.14-64/python.exe" .alethe/query_graph.py <termo>`.
- O grafo AST é atualizado localmente, sem LLM:
  - Incremental: `"C:/Users/longo.juliano/AppData/Local/Python/pythoncore-3.14-64/python.exe" -m graphify update .`
  - Criação inicial (se `graphify-out/graph.json` não existir): `"C:/Users/longo.juliano/AppData/Local/Python/pythoncore-3.14-64/python.exe" -m graphify extract . --code-only`
- Ignore sempre `node_modules`, `dist`, `logs`, `.git` e `.quasar` (`.graphifyignore`).
- O MCP **JEV** é obrigatório e nunca deve ser desativado: use-o para classificar intenção e escopo antes de expandir a análise.
- **Guias de Domínio do Repositório:** `SKILL-BACKEND.md`, `SKILL-FRONTEND.md` — leia apenas a seção relevante à camada alterada.

## 3. Edição, Padrões e Validação Única
- Diffs cirúrgicos com `Edit`; proibido reescrever arquivos existentes inteiros. Use `Grep` antes de `Read` e leia só os trechos necessários.
- Agrupe as edições e valide uma única vez: `"C:/Users/longo.juliano/AppData/Local/Python/pythoncore-3.14-64/python.exe" .alethe/validate.py` (log completo em `.alethe/last-run.log`; em falha mostra só as últimas 30 linhas).
- No Windows, o Bash do Claude Code é Git Bash: prefira os scripts de `.alethe/` a encadear comandos.
- **Padrões Fullstack (Backend + Frontend):** TypeScript strict (proibido `any`), rotas sem extensão, validação explícita nos schemas do Fastify no Fastify com retorno de dados limpos sem máscaras; Vue 3 (`<script setup lang="ts">`), Composition API, Tailwind CSS, máscaras visuais exclusivas no frontend e regras de UI/UX da skill `gemini-frontend-design` em telas e componentes.

<!-- AUTO-CONTEXT-ENGINEERING-TRIGGER-CLAUDE -->
## 4. Gatilho Automático de Engenharia de Contexto (Prompt Natural)

Para **toda** solicitação recebida diretamente no Claude Code (mesmo sem usar `/wave` ou `/onda`), execute automaticamente este pipeline:

1. **Triagem & Memória Elephant:** Acione o MCP **JEV** para classificar a intenção. As invariantes de `.alethe/elephant-state.md` já estão no seu contexto (importadas no fim deste arquivo): não releia o arquivo.
2. **Pré-Filtragem Estrutural (`Graphify` AST + Busca Exata de Schema/SQL):**
   - Atualize o índice AST local (`"C:/Users/longo.juliano/AppData/Local/Python/pythoncore-3.14-64/python.exe" -m graphify update .`, ou `extract . --code-only` se `graphify-out/graph.json` não existir).
   - Consulte os símbolos, tabelas ou módulos envolvidos via `"C:/Users/longo.juliano/AppData/Local/Python/pythoncore-3.14-64/python.exe" .alethe/query_graph.py <termo>` sem ler JSONs brutos de `graphify-out`.
   - Quando a tarefa envolver tabelas SQL ou schemas Prisma, complemente com busca textual (`Grep`) pela string exata ignorando `node_modules`, `dist`, `logs`, `.git`, `.quasar`, `graphify-out`, `.alethe` e `.claude`.
3. **Planejamento Cirúrgico (`.alethe/waves/current-plan.md`):**
   - Delegue ao subagente `alethe-planner` (ou inspecione apenas os trechos indispensáveis) e grave o plano completo (arquivos, linhas e preview dos diffs) em `.alethe/waves/current-plan.md`.
4. **Regra de Aprovação vs. Execução Imediata:**
   - **Se o usuário pedir um plano e/ou solicitar aprovação explícita** (ex.: *"mostre o plano completo"*, *"aguarde a minha aprovação"*): exiba o plano completo no chat e **PARE imediatamente sem editar arquivos nem rodar comandos de modificação**.
   - **Se o usuário autorizar ou solicitar execução direta:** delegue a aplicação dos diffs ao subagente `alethe-executor`, valide com `"C:/Users/longo.juliano/AppData/Local/Python/pythoncore-3.14-64/python.exe" .alethe/validate.py`, rode `"C:/Users/longo.juliano/AppData/Local/Python/pythoncore-3.14-64/python.exe" .alethe/wave.py clean` e imprima `[GRAPHIFY + ALETHE + SWARM + JEV + ELEPHANT-GOLDFISH-MODEL VALIDATION (CLAUDE): OK]`.

<!-- Elephant: import relativo a este arquivo (.alethe/) -->
@elephant-state.md
