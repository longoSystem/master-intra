---
description: Onda Alethe sequencial (Planner → Executor) com contexto mínimo
argument-hint: <descrição da tarefa>
---
Tarefa: $ARGUMENTS

1. Se `.alethe/waves/wave-context.md` não existir, rode `"C:/Users/longo.juliano/AppData/Local/Python/pythoncore-3.14-64/python.exe" .alethe/wave.py prepare --task "<tarefa acima>"`.
2. Delegue ao subagente `alethe-planner`. Não leia código você mesmo.
3. Com o plano gravado, delegue ao subagente `alethe-executor`. Nunca rode subagentes em paralelo.
4. Se o executor responder `FALHOU`, chame `alethe-planner-deep` com o resumo da falha e depois o `alethe-executor` uma última vez.
5. Responda em no máximo 3 linhas e sugira `/clear` antes da próxima onda.
