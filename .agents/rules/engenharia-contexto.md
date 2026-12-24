---
trigger: always_on
description: Aciona automaticamente JEV, Elephant, Graphify AST e Planejamento Cirúrgico em qualquer prompt natural
---

# Regra Permanente de Engenharia de Contexto

Esta regra aplica-se automaticamente a **todas** as mensagens enviadas pelo usuário no `agy`:

1. **Triagem e Estado Permanente:**
   - Acione o MCP **JEV** para classificar a intenção e o escopo técnico da solicitação.
   - Leia `.alethe/elephant-state.md` para carregar as invariantes do projeto.
- **Guias de Domínio do Repositório:** `SKILL-BACKEND.md`, `SKILL-FRONTEND.md` — leia apenas a seção relevante à camada alterada.
2. **Descoberta Estrutural sem Leitura Bruta:**
   - Execute `"C:/Users/longo.juliano/AppData/Local/Python/pythoncore-3.14-64/python.exe" -m graphify update .` (ou `"C:/Users/longo.juliano/AppData/Local/Python/pythoncore-3.14-64/python.exe" -m graphify extract . --code-only` se `graphify-out/graph.json` ainda não existir).
   - Consulte `"C:/Users/longo.juliano/AppData/Local/Python/pythoncore-3.14-64/python.exe" .alethe/query_graph.py <termo>` para cada símbolo, tabela, componente ou módulo mencionado. Nunca leia JSONs brutos de `graphify-out`.
   - Se a tarefa envolver tabelas SQL ou schemas Prisma, execute também busca textual pontual pelo identificador exato da tabela ignorando `node_modules`, `dist`, `logs`, `.git`, `.quasar`, `graphify-out` e `.alethe`.
3. **Plano Cirúrgico e Portão de Aprovação:**
   - Mapeie os contratos reais (campos, relações, DTOs Zod, tipos, props/emits) e grave o plano detalhado em `.alethe/waves/current-plan.md`.
   - **Se o usuário solicitar plano e aprovação** (ex.: *"crie um plano cirúrgico"*, *"mostre o plano completo"*, *"aguarde a minha aprovação"*): exiba o plano completo no chat (arquivos, linhas, contratos e diff proposto) e **interrompa imediatamente a execução aguardando aprovação**.
   - **Se o usuário autorizar ou pedir execução direta:** aplique os diffs cirúrgicos em lote sem reanalisar o repositório, valide com `"C:/Users/longo.juliano/AppData/Local/Python/pythoncore-3.14-64/python.exe" .alethe/validate.py` (lendo apenas as últimas 30 linhas em caso de erro), expurgue `.alethe/waves/` e imprima `[GRAPHIFY + ALETHE + SWARM + JEV + ELEPHANT-GOLDFISH-MODEL VALIDATION (AGY): OK]`.
