# Instruções do Projeto — Master Intra SaaS (Frontend)

## 1. Arquitetura, Padrões e Provedores (`gemini-4-hydrogen` / `claude-opus-5-5`)

- **Conexão Direta e Thinking (`agy`):** Opere exclusivamente via provedor nativo `antigravity` com `gemini-4-hydrogen` (sem proxies), reservando `thinking_level: "medium"` apenas para o planejamento da onda e `thinking_level: "none"` (ou `effort: null`, `reasoning: false`) para execução e leitura.
- **Execução no `Claude Code`:** Opere com `claude-opus-5-5` (`effortLevel: "medium"`), planejamento via `alethe-planner` (`MAX_THINKING_TOKENS=10000`) e execução cirúrgica via `alethe-executor` (`effort: "low"`, `MAX_THINKING_TOKENS=0`).
- **Estabilidade de Prefixo e Sessão:** Nunca altere este arquivo nem ative/desative MCPs no meio de uma onda (preserva o cache implícito de entrada); mantenha o *autocompact* travado (**400k** no `agy` / **200k** no `Claude Code`) e encerre ou limpe (`/clear`) a sessão após validar cada onda.
- Respeite a arquitetura e as convenções já existentes.
- Stack: HTML 5, CSS 3, JavaScript ES2022, TypeScript strict, Vue 3 e TailwindCSS.
- Novos componentes Vue devem utilizar `<script setup lang="ts">`.
- Não utilize `any`. Prefira tipos explícitos e contratos tipados.
- Preserve os contratos existentes de props, emits, eventos e APIs.
- Não invente APIs, imports, métodos ou componentes inexistentes.
- Priorize segurança, manutenibilidade, simplicidade e performance.
- Não introduza abstrações desnecessárias.
- Centralização de Enums e Constantes de Domínio.
- A responsabilidade de aplicar máscaras de formatação em valores de tela é exclusiva do frontend.
- Não remova blocos de código comentados durante refatorações.

## 2. Análise e Execução Cirúrgica

- Inspecione apenas os trechos de código-fonte real e dependências estritamente necessários antes de modificar arquivos.
- Identifique os estados, métodos, validações, eventos e regras de negócio relacionados à tarefa.
- **Diffs em Lote:** Nunca reescreva arquivos inteiros; aplique todas as edições cirúrgicas nos componentes, composables e stores antes de rodar a validação final.
- Preserve o comportamento atual e evite regressões.
- Reutilize os componentes, composables e tipos já existentes.

## 3. Execução de Tarefas Automatizadas

- Quando a tarefa fizer parte de uma sequência automatizada de prompts, implemente a etapa solicitada sem interromper o fluxo para solicitar confirmações intermediárias.
- Resolva ambiguidades de forma conservadora, priorizando o comportamento existente e a menor alteração necessária.
- Documente as premissas adotadas e impedimentos encontrados.
- Se faltar um requisito essencial ou houver risco de perda de dados, interrompa a execução e informe o problema.
- Não substitua a implementação por um plano ou uma análise: execute a tarefa solicitada.

## 4. Ativação Obrigatória de Ferramentas, Orquestração e Plugins (Graphify, Alethe Orchestrate, Swarm, JEV, Elephant-Goldfish-Model & Gemini-Frontend-Design)

Ao iniciar o processamento de qualquer etapa via agentes de IA (`agy` ou `Claude Code`), acione e utilize o `graphify`, o orquestrador `alethe`, a política de execução `swarm`, a skill/MCP `JEV`, o plugin `elephant-goldfish-model` e a skill `gemini-frontend-design`:

1. **Ferramenta `graphify` (Sem Leitura Bruta e Exclusões Estritas):**
   - **Regra Padrão (Sem Scan):** O `graphify` **NÃO** deve executar nova varredura completa caso `graphify-out/graph.json` já exista na raiz do projeto, nem deve ler arquivos JSON brutos inteiros (leitura direta de `graphify-out/**` é bloqueada).
   - **Atualização Incremental e Consulta Filtrada:** Atualize o índice local via `"C:/Users/longo.juliano/AppData/Local/Python/pythoncore-3.14-64/python.exe" -m graphify update .` e extraia apenas os nós e arestas do alvo via `"C:/Users/longo.juliano/AppData/Local/Python/pythoncore-3.14-64/python.exe" .alethe/query_graph.py <termo>` (ou `.alethe/waves/wave-context.md`).
   - **Condição de Fallback (Criação Inicial do Grafo):** Somente se `graphify-out/graph.json` não existir, execute a partir da raiz do projeto:
     ```bash
     "C:/Users/longo.juliano/AppData/Local/Python/pythoncore-3.14-64/python.exe" -m graphify extract . --code-only
     ```
   - Utilize o subgrafo filtrado para rastrear referências cruzadas (rotas, páginas, componentes, composables, stores, tipos e integrações com a API), validando imports, chamadas e contratos diretamente no código-fonte real antes de alterar arquivos.
   - Ao concluir, informe resumidamente quais caminhos de dependência foram verificados (sem declarar consulta ou atualização caso não tenham ocorrido).

2. **Skill / MCP `JEV` (Sempre Ativo):**
   - O MCP **JEV** é obrigatório e nunca deve ser desativado. Acione-o logo no início da sessão para classificar a tarefa, validar o contexto técnico e verificar a integridade dos requisitos antes e depois das alterações, cruzando as informações com o grafo extraído de `graphify-out`.
   - Utilize o MCP `JEV` para apoiar decisões técnicas e de tipagem estrita (`TypeScript strict`) somente quando disponível no ambiente atual; nunca simule nem declare o uso de ferramentas não executadas.

3. **Orquestrador `alethe` (Alethe Orchestrate):**
   - Utilize o `alethe` para decompor tarefas em ondas (*waves*) estritamente sequenciais com controle de dependências e plano gravado em `.alethe/waves/current-plan.md`.
   - **Configuração de Perfil:** No `agy`, aplique `thinking_level: "medium"` no planejamento (`.alethe/prompts/planner-agy.md`) e `thinking_level: "none"` na execução (`.alethe/prompts/executor-agy.md`); no `Claude Code`, utilize os subagentes isolados `alethe-planner` (`effort: "medium"`) e `alethe-executor` (`effort: "low"`).
   - Distribua as etapas entre planejamento cirúrgico, implementação, validação de reatividade/tipos e auditoria de regressão sem concentrar todo o histórico em uma única janela longa.

4. **Política de `swarm` (Economia de Cota por Cliente):**
   - **No `agy` e no `Claude Code`:** Mantenha o `SWARM` / *agent teams* **desativado** (`enabled: false`, `parallelism: false`, `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=0`), executando exclusivamente ondas sequenciais no `alethe` para evitar multiplicação de contexto base e preservar o *prompt cache*.

5. **Plugin `elephant-goldfish-model` (Gestão de Memória de Contexto):**
   - **Memória Estrutural Persistente (*Elephant* — `.alethe/elephant-state.md`):** Mantida abaixo de **800 tokens** com invariantes arquiteturais do frontend (Vue 3 `<script setup lang="ts">`, TailwindCSS, TypeScript strict, máscaras exclusivas na tela e preservação de comentários).
   - **Contexto Operacional Imediato (*Goldfish*):** Janela descartável limpa por onda/componente alterado; expurgue `.alethe/waves/` após concluir a validação.

6. **Evidência de Execução:**
   - Antes de finalizar a resposta ou tarefa, imprima obrigatoriamente o bloco resumido de validação indicando o ambiente executor (`AGY` ou `CLAUDE`):
     `[GRAPHIFY + ALETHE + SWARM + JEV + ELEPHANT-GOLDFISH-MODEL + GEMINI-FRONTEND-DESIGN VALIDATION (<EXECUTOR>): OK]`

7. **Skill `gemini-frontend-design` (Regras de UI/UX):**
   - Em qualquer criação ou redesign de telas, páginas ou componentes, acione a skill `gemini-frontend-design` e aplique suas regras de construção de UI/UX (layout, cor, tipografia, imagens e animação).
   - Aplique essas regras dentro da stack oficial (Vue 3 `<script setup lang="ts">` + TailwindCSS), reutilizando os componentes existentes e sem instalar novas dependências sem aprovação explícita.

## 5. Escopo, Integridade e Validação Silenciosa

- Altere somente os arquivos diretamente relacionados à tarefa.
- Não refatore módulos adjacentes sem necessidade.
- Não instale novas dependências sem aprovação explícita.
- Não execute `git commit`, `git push` ou operações destrutivas automaticamente.
- Não remova funcionalidades existentes sem transferir e validar sua implementação no local apropriado.
- **Validação Única e Silenciosa (PowerShell / Git Bash):** Nunca encadeie comandos com `&&`. Execute a validação única via `"C:/Users/longo.juliano/AppData/Local/Python/pythoncore-3.14-64/python.exe" .alethe/validate.py` (saída completa gravada em `.alethe/last-run.log`; em caso de falha exibe apenas as **últimas 30 linhas**). Nunca execute `npm run build:dev` ou `npm run build:homolog`.
- Não corrija problemas preexistentes fora do escopo sem necessidade.
- Ao concluir, informe os arquivos alterados, contratos relevantes, validações executadas, caminhos de dependência verificados e eventuais erros encontrados.
