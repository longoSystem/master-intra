# Regra Permanente de Engenharia de Contexto (Claude Code)

Esta regra aplica-se automaticamente a **todas** as mensagens enviadas pelo usuário no Claude Code:

1. **Triagem e Estado Permanente:**
   - Acione o MCP **JEV** para classificar a intenção e o escopo técnico da solicitação.
   - As invariantes de `.alethe/elephant-state.md` já estão no contexto (importadas via CLAUDE.md): não releia o arquivo.
- **Guias de Domínio do Repositório:** `SKILL-BACKEND.md`, `SKILL-FRONTEND.md` — leia apenas a seção relevante à camada alterada.
2. **Descoberta Estrutural sem Leitura Bruta:**
   - Execute `"C:/Users/longo.juliano/AppData/Local/Python/pythoncore-3.14-64/python.exe" -m graphify update .` (ou `"C:/Users/longo.juliano/AppData/Local/Python/pythoncore-3.14-64/python.exe" -m graphify extract . --code-only` se `graphify-out/graph.json` ainda não existir).
   - Consulte `"C:/Users/longo.juliano/AppData/Local/Python/pythoncore-3.14-64/python.exe" .alethe/query_graph.py <termo>` para cada símbolo, tabela, componente ou módulo mencionado. Nunca leia JSONs brutos de `graphify-out`.
   - Se a tarefa envolver tabelas SQL ou schemas Prisma, execute também `Grep` pontual pelo identificador exato da tabela ignorando `node_modules`, `dist`, `logs`, `.git`, `.quasar`, `graphify-out`, `.alethe` e `.claude`.
3. **Plano Cirúrgico e Portão de Aprovação:**
   - Mapeie os contratos reais (campos, relações, DTOs Zod, tipos, props/emits) e grave o plano detalhado em `.alethe/waves/current-plan.md`.
   - **Se o usuário solicitar plano e aprovação** (ex.: *"crie um plano cirúrgico"*, *"mostre o plano completo"*, *"aguarde a minha aprovação"*): exiba o plano completo no chat (arquivos, linhas, contratos e diff proposto) e **interrompa imediatamente a execução aguardando aprovação**.
   - **Se o usuário autorizar ou pedir execução direta:** delegue ao subagente `alethe-executor` (ou aplique os diffs cirúrgicos em lote com `Edit` sem reanalisar o código), valide com `"C:/Users/longo.juliano/AppData/Local/Python/pythoncore-3.14-64/python.exe" .alethe/validate.py`, rode `"C:/Users/longo.juliano/AppData/Local/Python/pythoncore-3.14-64/python.exe" .alethe/wave.py clean` e imprima `[GRAPHIFY + ALETHE + SWARM + JEV + ELEPHANT-GOLDFISH-MODEL VALIDATION (CLAUDE): OK]`.
