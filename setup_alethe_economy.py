r''' python .\setup_alethe_economy.py
     python .\setup_alethe_economy.py --restore-mcp
'''

from __future__ import annotations

import argparse
from datetime import datetime
import json
from pathlib import Path
import py_compile
import shutil
import stat
import subprocess
import sys


PROTECTED_MCP_KEYWORDS = ("jev", "jham", "nli", "server.py")
EXCLUDED_SCAN_DIRS = [
    "node_modules",
    "dist",
    "logs",
    ".git",
    ".quasar",
    "graphify-out",
    ".alethe",
    ".gemini",
    ".agents",
    ".claude",
    "coverage",
]
VALIDATION_PRIORITY = ("typecheck", "type-check", "check-types", "vue-tsc", "build")
SKILL_FILES = ("SKILL-BACKEND.md", "SKILL-FRONTEND.md", "AGENTS.md")
AUTO_TRIGGER_MARKER = "<!-- AUTO-CONTEXT-ENGINEERING-TRIGGER -->"
TOPO_START = "<!-- alethe:topologia:inicio -->"
TOPO_END = "<!-- alethe:topologia:fim -->"
VALIDATION_TIMEOUT_S = 900
STAMP = datetime.now().strftime("%Y%m%d_%H%M%S")


def write_lf(path: Path, content: str) -> None:
    """Grava arquivo em UTF-8 sem BOM e com quebra de linha LF."""
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="\n") as f:
        f.write(content.strip() + "\n")


def backup_file(path: Path, backup_dir: Path) -> Path | None:
    """Copia o arquivo existente para .alethe/backups/ com timestamp antes de alterar ou remover."""
    if not path.is_file():
        return None
    backup_dir.mkdir(parents=True, exist_ok=True)
    bak = backup_dir / f"{path.name}.bak_{STAMP}"
    shutil.copy2(path, bak)
    return bak


def write_managed(path: Path, content: str, backup_dir: Path) -> str:
    """Grava arquivo gerenciado; faz backup somente se já existia com conteúdo diferente."""
    normalized = content.strip() + "\n"
    if path.is_file():
        current = path.read_text(encoding="utf-8", errors="replace").replace("\r\n", "\n")
        if current == normalized:
            return "inalterado"
        backup_file(path, backup_dir)
        write_lf(path, content)
        return "recriado (backup salvo)"
    write_lf(path, content)
    return "criado"


def is_protected_mcp(name: str, cfg: object) -> bool:
    """Identifica o servidor MCP JEV (e variantes JHAM/NLI/server.py) para mantê-lo sempre ativo."""
    serialized = json.dumps(cfg, ensure_ascii=False) if isinstance(cfg, dict) else ""
    haystack = f"{name} {serialized}".lower()
    return any(key in haystack for key in PROTECTED_MCP_KEYWORDS)


def detect_project_profile(root: Path) -> dict[str, object]:
    """Inspeciona package.json da raiz e subprojetos (subpastas com package.json, apps/*, packages/*)."""
    pkg_files: list[Path] = []
    root_pkg = root / "package.json"
    if root_pkg.is_file():
        pkg_files.append(root_pkg)

    excluded_set = set(EXCLUDED_SCAN_DIRS)
    for child in sorted(root.iterdir()):
        if child.is_dir() and child.name not in excluded_set and not child.name.startswith("."):
            direct_pkg = child / "package.json"
            if direct_pkg.is_file():
                pkg_files.append(direct_pkg)
            if child.name in ("apps", "packages"):
                for nested in sorted(child.glob("*/package.json")):
                    pkg_files.append(nested)

    deps: set[str] = set()
    workspaces: list[str] = []
    root_cmd: str | None = None
    sub_cmds: list[str] = []

    for pkg_path in pkg_files:
        try:
            data = json.loads(pkg_path.read_text(encoding="utf-8"))
        except Exception:
            continue
        if not isinstance(data, dict):
            continue

        rel = pkg_path.parent.relative_to(root).as_posix()
        if rel != "." and rel not in workspaces:
            workspaces.append(rel)

        for section in ("dependencies", "devDependencies"):
            block = data.get(section)
            if isinstance(block, dict):
                deps.update(k.lower() for k in block.keys())

        scripts = data.get("scripts")
        if isinstance(scripts, dict):
            chosen = next((c for c in VALIDATION_PRIORITY if c in scripts), None)
            if chosen:
                if rel == ".":
                    root_cmd = f"npm run {chosen}"
                else:
                    sub_cmds.append(f"npm --prefix {rel} run {chosen}")

    if root_cmd:
        validation_cmds = [root_cmd]
    elif sub_cmds:
        validation_cmds = sub_cmds
    elif "vue-tsc" in deps or "vue" in deps:
        validation_cmds = ["npx vue-tsc --noEmit"]
    else:
        validation_cmds = ["npx tsc --noEmit"]

    is_frontend = "vue" in deps or "quasar" in deps
    is_backend = "fastify" in deps or "prisma" in deps or "@prisma/client" in deps
    uses_zod = "zod" in deps

    stack_tags: list[str] = []
    if "fastify" in deps:
        stack_tags.append("Fastify")
    if uses_zod:
        stack_tags.append("Zod")
    if "prisma" in deps or "@prisma/client" in deps:
        stack_tags.append("Prisma ORM")
    if "vue" in deps:
        stack_tags.append("Vue 3 (Composition API)")
    if "quasar" in deps:
        stack_tags.append("Quasar")
    if "pinia" in deps:
        stack_tags.append("Pinia")
    if "tailwindcss" in deps:
        stack_tags.append("Tailwind CSS")
    if "typescript" in deps:
        stack_tags.append("TypeScript Strict")

    if is_frontend and not is_backend:
        project_kind = "Frontend"
    elif is_backend and not is_frontend:
        project_kind = "Backend"
    else:
        project_kind = "Fullstack"

    return {
        "project_kind": project_kind,
        "is_frontend": is_frontend,
        "is_backend": is_backend,
        "uses_zod": uses_zod,
        "is_monorepo": len(workspaces) > 0,
        "workspaces": workspaces,
        "stack": ", ".join(stack_tags) if stack_tags else "TypeScript / Node.js / Vue 3",
        "validation_cmds": validation_cmds,
    }


def build_skill_backend_md(python_bin: str) -> str:
    return (
        r"""# Instruções do Projeto — Master Intra SaaS (Backend)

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
   - **Atualização Incremental e Consulta Filtrada:** Atualize o índice local via `"__PYTHON_BIN__" -m graphify update .` e extraia apenas os nós e arestas do alvo via `"__PYTHON_BIN__" .alethe/query_graph.py <termo>` (ou `.alethe/waves/wave-context.md`).
   - **Condição de Fallback (Criação Inicial do Grafo):** Somente se `graphify-out/graph.json` não existir, execute a partir da raiz do projeto:
     ```bash
     "__PYTHON_BIN__" -m graphify extract . --code-only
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
- **Validação Única e Silenciosa (PowerShell / Git Bash):** Nunca encadeie comandos com `&&`. Execute a validação única via `"__PYTHON_BIN__" .alethe/validate.py` (saída completa gravada em `.alethe/last-run.log`; em caso de falha exibe apenas as **últimas 30 linhas**). Nunca execute `npm run build:dev` ou `npm run build:homolog`.
- Não corrija problemas preexistentes fora do escopo sem necessidade.
- Ao concluir, informe os arquivos alterados, contratos relevantes, validações executadas, caminhos de dependência verificados e eventuais erros encontrados.
"""
        .replace("__PYTHON_BIN__", python_bin)
    )


def build_skill_frontend_md(python_bin: str) -> str:
    return (
        r"""# Instruções do Projeto — Master Intra SaaS (Frontend)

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
   - **Atualização Incremental e Consulta Filtrada:** Atualize o índice local via `"__PYTHON_BIN__" -m graphify update .` e extraia apenas os nós e arestas do alvo via `"__PYTHON_BIN__" .alethe/query_graph.py <termo>` (ou `.alethe/waves/wave-context.md`).
   - **Condição de Fallback (Criação Inicial do Grafo):** Somente se `graphify-out/graph.json` não existir, execute a partir da raiz do projeto:
     ```bash
     "__PYTHON_BIN__" -m graphify extract . --code-only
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
- **Validação Única e Silenciosa (PowerShell / Git Bash):** Nunca encadeie comandos com `&&`. Execute a validação única via `"__PYTHON_BIN__" .alethe/validate.py` (saída completa gravada em `.alethe/last-run.log`; em caso de falha exibe apenas as **últimas 30 linhas**). Nunca execute `npm run build:dev` ou `npm run build:homolog`.
- Não corrija problemas preexistentes fora do escopo sem necessidade.
- Ao concluir, informe os arquivos alterados, contratos relevantes, validações executadas, caminhos de dependência verificados e eventuais erros encontrados.
"""
        .replace("__PYTHON_BIN__", python_bin)
    )


def sync_domain_skills_and_cleanup(root: Path, python_bin: str, backup_dir: Path) -> tuple[dict[str, str], list[str]]:
    """Faz backup e recria SKILL-BACKEND.md e SKILL-FRONTEND.md na raiz e remove configurações obsoletas."""
    backup_dir.mkdir(parents=True, exist_ok=True)
    skills_report: dict[str, str] = {}

    skills_targets = {
        root / "SKILL-BACKEND.md": build_skill_backend_md(python_bin),
        root / "SKILL-FRONTEND.md": build_skill_frontend_md(python_bin),
    }
    for skill_path, content in skills_targets.items():
        skills_report[skill_path.name] = write_managed(skill_path, content, backup_dir)

    removed_obsolete: list[str] = []

    # 1. Remove CLAUDE.local.md (substituído pelo import @.alethe/CLAUDE.alethe.md no CLAUDE.md raiz)
    claude_local = root / "CLAUDE.local.md"
    if claude_local.is_file():
        backup_file(claude_local, backup_dir)
        claude_local.unlink()
        removed_obsolete.append("CLAUDE.local.md")

    # 2. Remove prompts genéricos legados que colidiam entre agy e Claude Code
    obsolete_rel_paths = [
        ".alethe/prompts/planner.md",
        ".alethe/prompts/executor.md",
        ".alethe/config.agy.yaml",
        ".claude/agents/planner.md",
        ".claude/agents/executor.md",
    ]
    for rel in obsolete_rel_paths:
        target = root / rel
        if target.is_file():
            backup_file(target, backup_dir)
            target.unlink()
            removed_obsolete.append(rel)

    # 3. Move backups antigos espalhados na raiz para .alethe/backups/
    for stray_bak in sorted(root.glob("*.bak_*")):
        if stray_bak.is_file():
            dest = backup_dir / stray_bak.name
            if dest.exists():
                stray_bak.unlink()
            else:
                shutil.move(str(stray_bak), str(dest))
            removed_obsolete.append(f"{stray_bak.name} -> .alethe/backups/")

    # 4. Consolida pasta legada .alethe/.backups em .alethe/backups
    legacy_bak_dir = root / ".alethe" / ".backups"
    if legacy_bak_dir.is_dir():
        for item in legacy_bak_dir.iterdir():
            if item.is_file():
                dest = backup_dir / item.name
                if dest.exists():
                    item.unlink()
                else:
                    shutil.move(str(item), str(dest))
        try:
            legacy_bak_dir.rmdir()
        except OSError:
            pass

    return skills_report, removed_obsolete


def ensure_agy_hook_command(
    hooks_root: dict[str, object],
    event_name: str,
    hook_name: str,
    command_str: str,
) -> None:
    """Registra um comando de hook no evento especificado do Antigravity CLI sem duplicar."""
    event_entries = hooks_root.get(event_name)
    if not isinstance(event_entries, list):
        event_entries = []

    for entry in event_entries:
        if not isinstance(entry, dict):
            continue
        inner_hooks = entry.get("hooks")
        if isinstance(inner_hooks, list):
            for h in inner_hooks:
                if isinstance(h, dict) and str(h.get("command", "")).strip() == command_str:
                    hooks_root[event_name] = event_entries
                    return

    event_entries.append(
        {
            "matcher": "*",
            "hooks": [
                {
                    "name": hook_name,
                    "type": "command",
                    "command": command_str,
                    "timeout": 5000,
                }
            ],
        }
    )
    hooks_root[event_name] = event_entries


def configure_settings_json(
    settings_path: Path,
    backup_dir: Path,
    prune_idle_mcps: bool = True,
    route_hook_cmd: str | None = None,
) -> tuple[Path, list[str], list[str]]:
    """Configura settings.json travando modelo, autocompact, blindando o MCP JEV e registrando hooks."""
    settings: dict[str, object] = {}
    if settings_path.is_file():
        backup_file(settings_path, backup_dir)
        try:
            loaded = json.loads(settings_path.read_text(encoding="utf-8"))
            if isinstance(loaded, dict):
                settings = loaded
        except Exception:
            settings = {}

    settings["model"] = "gemini-4-hydrogen"
    settings["thinkingLevel"] = "medium"
    settings["autoCompactTokens"] = 400000
    settings["contextFileName"] = "GEMINI.md"

    if route_hook_cmd:
        hooks_block = settings.get("hooks")
        if not isinstance(hooks_block, dict):
            hooks_block = {}
        ensure_agy_hook_command(hooks_block, "BeforeAgent", "route-thinking-before", route_hook_cmd)
        ensure_agy_hook_command(hooks_block, "AfterAgent", "route-thinking-after", route_hook_cmd)
        settings["hooks"] = hooks_block

    disabled_mcps: list[str] = []
    kept_mcps: list[str] = []

    mcp_servers = settings.get("mcpServers")
    if isinstance(mcp_servers, dict):
        for name, cfg in mcp_servers.items():
            if not isinstance(cfg, dict):
                continue
            if is_protected_mcp(name, cfg):
                cfg.pop("disabled", None)
                cfg["enabled"] = True
                kept_mcps.append(name)
            elif prune_idle_mcps:
                cfg["disabled"] = True
                disabled_mcps.append(name)

    settings_path.parent.mkdir(parents=True, exist_ok=True)
    settings_path.write_text(
        json.dumps(settings, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
        newline="\n",
    )
    return settings_path, kept_mcps, disabled_mcps


def protect_antigravity_mcp_configs(backup_dir: Path, prune_idle_mcps: bool = True) -> tuple[list[str], list[str]]:
    """Garante que o JEV continue ativo em configs do Antigravity e pausa ociosos."""
    candidates = [
        Path.home() / ".gemini" / "antigravity" / "mcp_config.json",
        Path.home() / ".gemini" / "antigravity" / "settings.json",
        Path.home() / ".gemini" / "mcp_config.json",
    ]
    protected_found: list[str] = []
    disabled_found: list[str] = []

    for cfg_path in candidates:
        if not cfg_path.is_file():
            continue
        backup_file(cfg_path, backup_dir)
        try:
            data = json.loads(cfg_path.read_text(encoding="utf-8"))
        except Exception:
            continue
        if not isinstance(data, dict):
            continue

        if cfg_path.name == "settings.json":
            data["model"] = "gemini-4-hydrogen"
            data["autoCompactTokens"] = 400000
            data["contextFileName"] = "GEMINI.md"

        servers = data.get("mcpServers")
        if isinstance(servers, dict):
            for name, cfg in servers.items():
                if not isinstance(cfg, dict):
                    continue
                if is_protected_mcp(name, cfg):
                    cfg.pop("disabled", None)
                    cfg["enabled"] = True
                    protected_found.append(f"{name} ({cfg_path.name})")
                elif prune_idle_mcps:
                    cfg["disabled"] = True
                    disabled_found.append(f"{name} ({cfg_path.name})")

        cfg_path.write_text(
            json.dumps(data, indent=2, ensure_ascii=False) + "\n",
            encoding="utf-8",
            newline="\n",
        )

    return protected_found, disabled_found


def restore_all_mcps(backup_dir: Path) -> None:
    """Reativa servidores MCP previamente pausados em settings.json e mcp_config.json."""
    targets = [
        Path.cwd() / ".gemini" / "settings.json",
        Path.home() / ".gemini" / "settings.json",
        Path.home() / ".gemini" / "antigravity" / "settings.json",
        Path.home() / ".gemini" / "antigravity" / "mcp_config.json",
        Path.home() / ".gemini" / "mcp_config.json",
    ]
    restored_total: list[str] = []
    for target in targets:
        if not target.is_file():
            continue
        backup_file(target, backup_dir)
        try:
            data = json.loads(target.read_text(encoding="utf-8"))
        except Exception:
            continue
        servers = data.get("mcpServers")
        if isinstance(servers, dict):
            for name, cfg in servers.items():
                if isinstance(cfg, dict) and cfg.get("disabled") is True:
                    cfg.pop("disabled", None)
                    cfg["enabled"] = True
                    restored_total.append(f"{name} ({target.name})")
        target.write_text(
            json.dumps(data, indent=2, ensure_ascii=False) + "\n",
            encoding="utf-8",
            newline="\n",
        )
    print(f"MCPs reativados: {restored_total if restored_total else 'nenhum estava desativado'}")


def ensure_elephant_state(
    path: Path,
    topology_block: str,
    invariants_block: str,
    project_kind: str,
    backup_dir: Path,
) -> str:
    """Cria o elephant-state ou atualiza apenas o bloco de topologia preservando invariantes e commits."""
    if not path.is_file():
        write_lf(
            path,
            f"""# Elephant State — Invariantes do Projeto ({project_kind})

{TOPO_START}
{topology_block}
{TOPO_END}

{invariants_block}

## Últimos Commits (Auto-atualizado via Git Hook)
- [Setup] Engenharia de Contexto Automática {project_kind} configurada (Graphify 0.9.91 + Alethe + Elephant-Goldfish + JEV + Hook Thinking).
""",
        )
        return "criado"

    text = path.read_text(encoding="utf-8", errors="replace")
    if TOPO_START in text and TOPO_END in text:
        head, rest = text.split(TOPO_START, 1)
        _, tail = rest.split(TOPO_END, 1)
        new_text = f"{head}{TOPO_START}\n{topology_block}\n{TOPO_END}{tail}"
        if new_text != text:
            backup_file(path, backup_dir)
            write_lf(path, new_text)
            return "topologia atualizada"
        return "inalterado"
    return "preservado (sem marcadores de topologia)"


def update_gitignore(root: Path) -> None:
    gitignore = root / ".gitignore"
    entries = [
        ".alethe/waves/",
        ".alethe/last-run.log",
        ".alethe/backups/",
        ".gemini/*.bak_*",
        "*.bak_*",
    ]
    existing = gitignore.read_text(encoding="utf-8") if gitignore.is_file() else ""
    lines = [line.strip() for line in existing.splitlines()]
    missing = [e for e in entries if e not in lines]
    if missing:
        prefix = existing.rstrip() + ("\n\n" if existing.strip() else "")
        addition = "# Alethe & Antigravity runtime artifacts\n" + "\n".join(missing) + "\n"
        write_lf(gitignore, prefix + addition)


def main() -> None:
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

    root = Path.cwd()
    backup_dir = root / ".alethe" / "backups"

    parser = argparse.ArgumentParser(
        description="Setup completo de Engenharia de Contexto Automática no Antigravity CLI com Hook de Thinking"
    )
    parser.add_argument(
        "--restore-mcp",
        action="store_true",
        help="Reativa todos os servidores MCP pausados em settings.json e mcp_config.json",
    )
    args = parser.parse_args()

    if args.restore_mcp:
        restore_all_mcps(backup_dir)
        return

    python_bin = Path(sys.executable).as_posix()
    global_settings = Path.home() / ".gemini" / "settings.json"
    fence = chr(96) * 3

    profile = detect_project_profile(root)
    project_kind = str(profile["project_kind"])
    is_frontend = bool(profile["is_frontend"])
    is_backend = bool(profile["is_backend"])
    uses_zod = bool(profile["uses_zod"])
    stack_str = str(profile["stack"])
    validation_cmds = list(profile["validation_cmds"])  # type: ignore[arg-type]
    workspaces = list(profile["workspaces"])  # type: ignore[arg-type]
    ws_note = f"Monorepo ({', '.join(workspaces)})" if workspaces else "Repositório único"

    # 1. Backup + Recriação de SKILL-BACKEND.md e SKILL-FRONTEND.md + Limpeza de obsoletos
    skills_report, removed_obsolete = sync_domain_skills_and_cleanup(root, python_bin, backup_dir)

    graphifyignore = "\n".join(f"{d}/" for d in EXCLUDED_SCAN_DIRS) + "\n"
    write_lf(root / ".graphifyignore", graphifyignore)

    zod_note = "com Zod na validação de DTOs" if uses_zod else "nos schemas do Fastify"
    # Sem package.json detectado (projeto ainda sem código), aplica as regras Fullstack das duas SKILLs.
    if (is_frontend and is_backend) or not (is_frontend or is_backend):
        domain_rules_gemini = (
            f"- **Padrões Fullstack (Backend + Frontend):** TypeScript strict (proibido `any`), rotas sem extensão, "
            f"validação explícita {zod_note} no Fastify com retorno de dados limpos sem máscaras; "
            f"Vue 3 (`<script setup lang=\"ts\">`), Composition API, Tailwind CSS, máscaras visuais exclusivas no frontend "
            f"e regras de UI/UX da skill `gemini-frontend-design` em telas e componentes."
        )
        elephant_invariants = f"""## Regras Inegociáveis
1. **Tipagem & Contratos:** Zero uso de `any`; enums/constantes centralizados; rotas HTTP sem extensão e contratos (`props`, `emits`, DTOs) explicitamente tipados.
2. **Backend (Fastify + Prisma):** Validação explícita {zod_note} antes da camada de serviço; API retorna dados brutos limpos sem máscaras.
3. **Frontend (Vue 3 + TailwindCSS):** Novos componentes em `<script setup lang="ts">`; máscaras de formatação aplicadas exclusivamente na tela; UI/UX conforme a skill `gemini-frontend-design`.
4. **Integridade:** Preservar blocos comentados; nunca executar `npm run build:dev` ou `npm run build:homolog`."""
        target_example = "caminho/backend/arquivo.ts ou caminho/frontend/Componente.vue"
    elif is_frontend:
        domain_rules_gemini = (
            "- **Padrões de Frontend:** Vue 3 com `<script setup lang=\"ts\">`, Composition API, Tailwind CSS, "
            "TypeScript strict (proibido `any`), rotas sem extensão, contratos tipados de `props`/`emits`/APIs "
            "e máscaras de formatação aplicadas exclusivamente no frontend; regras de UI/UX da skill `gemini-frontend-design`."
        )
        elephant_invariants = """## Regras Inegociáveis
1. **Stack & Tipagem:** Vue 3 (`<script setup lang="ts">`), Composition API, Tailwind CSS e TypeScript strict (zero `any`); `props`, `emits`, enums e contratos de API explicitamente tipados.
2. **Rotas & Apresentação:** Rotas sem extensão; máscaras de formatação aplicadas exclusivamente no frontend sobre dados limpos da API; UI/UX conforme a skill `gemini-frontend-design`.
3. **Integridade:** Reutilizar componentes/composables existentes; não remover blocos comentados; nunca executar `npm run build:dev` ou `npm run build:homolog`."""
        target_example = "caminho/ComponenteOuComposable.vue"
    else:
        domain_rules_gemini = (
            f"- **Padrões de Backend:** TypeScript strict (proibido `any`), rotas sem extensão, "
            f"payloads de API sem máscaras (formatação visual apenas no frontend) e validação explícita {zod_note} no Fastify."
        )
        elephant_invariants = f"""## Regras Inegociáveis
1. **Tipagem:** Zero uso de `any`; enums e contratos centralizados no domínio.
2. **Contratos HTTP:** Rotas sem extensão; respostas retornam dados brutos limpos sem máscaras.
3. **Fronteiras:** Validação explícita {zod_note} no Fastify antes da camada de serviço; nunca executar `npm run build:dev` ou `npm run build:homolog`."""
        target_example = "caminho/arquivo.ts"

    skill_files = [s for s in SKILL_FILES if (root / s).is_file()]
    skill_line = (
        "- **Guias de Domínio do Repositório:** "
        + ", ".join(f"`{s}`" for s in skill_files)
        + " — leia apenas a seção relevante à camada alterada."
    )
    validate_cmd_str = f'"{python_bin}" .alethe/validate.py'

    auto_trigger_rule = (
        r"""<!-- AUTO-CONTEXT-ENGINEERING-TRIGGER -->
## 5. Gatilho Automático de Engenharia de Contexto (Prompt Natural no `agy`)

Para **toda** solicitação recebida diretamente no chat do `agy` (sem exigir comandos especiais como `/onda`), execute automaticamente este pipeline antes de responder ou alterar código:

1. **Triagem & Memória Elephant:** Acione o MCP **JEV** para classificar a intenção e leia `.alethe/elephant-state.md` para carregar as invariantes do projeto.
__SKILL_LINE__
2. **Pré-Filtragem Estrutural (`Graphify` AST + Busca Exata de Schema/SQL):**
   - Atualize o índice AST local sem tokens de LLM: `"__PYTHON_BIN__" -m graphify update .` (ou `"__PYTHON_BIN__" -m graphify extract . --code-only` se `graphify-out/graph.json` não existir).
   - Consulte os símbolos, tabelas ou módulos envolvidos via `"__PYTHON_BIN__" .alethe/query_graph.py <termo>` sem ler arquivos JSON brutos de `graphify-out`.
   - Quando a tarefa envolver nomes de tabelas de banco de dados, schemas Prisma ou SQL bruto, complemente a consulta AST com uma busca textual pontual pela string exata ignorando `node_modules`, `dist`, `logs`, `.git`, `.quasar`, `graphify-out` e `.alethe`.
3. **Planejamento Cirúrgico (`.alethe/waves/current-plan.md`):**
   - Inspecione apenas os trechos indispensáveis dos arquivos reais impactados (e o contrato da entidade substituta, se houver) e grave o plano completo (arquivos, linhas e preview dos diffs) em `.alethe/waves/current-plan.md`.
4. **Regra de Aprovação vs. Execução Imediata:**
   - **Se o usuário pedir um plano e/ou solicitar aprovação explícita** (ex.: *"mostre o plano completo"*, *"aguarde a minha aprovação"*): exiba o plano completo no chat e **PARE imediatamente sem editar arquivos nem rodar comandos de modificação**.
   - **Se o usuário solicitar execução direta** (ou após aprovar o plano, quando o hook `.gemini/hooks/route_thinking.py` alterna `thinkingLevel` para `none`): aplique os diffs cirúrgicos em lote sem reanalisar o repositório, valide com `__VALIDATE_CMD__` (lendo apenas as últimas 30 linhas em caso de falha), expurgue `.alethe/waves/` e imprima `[GRAPHIFY + ALETHE + SWARM + JEV + ELEPHANT-GOLDFISH-MODEL VALIDATION (AGY): OK]`.
"""
        .replace("__PYTHON_BIN__", python_bin)
        .replace("__VALIDATE_CMD__", validate_cmd_str)
        .replace("__SKILL_LINE__", skill_line)
    )

    gemini_md = (
        r"""# Diretrizes Globais — Antigravity CLI (Engenharia de Contexto __PROJECT_KIND__)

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
- **Proibido ler `graphify-out` bruto:** Consulte apenas o subgrafo do alvo via `"__PYTHON_BIN__" .alethe/query_graph.py <termo>`.
- **Atualização Sem LLM (AST Local):**
  - Atualização incremental: `"__PYTHON_BIN__" -m graphify update .`
  - Criação inicial (se `graphify-out/graph.json` não existir): `"__PYTHON_BIN__" -m graphify extract . --code-only`
- **Exclusões Obrigatórias (`.graphifyignore`):** Ignore sempre `node_modules`, `dist`, `logs`, `.git` e `.quasar`.
- **Triagem JEV (Sempre Ativo):** O MCP **JEV** é obrigatório e nunca deve ser desativado; utilize-o para classificar intenção e escopo antes de expandir análises.

## 4. Higiene de Edição e Terminal (Windows / PowerShell)
- **Compatibilidade PowerShell:** Nunca encadeie comandos usando `&&` (use `;` ou comandos separados).
- **Diffs Cirúrgicos:** Proibida reescrita completa de arquivos existentes; edite apenas blocos mínimos e agrupe todas as edições antes de validar.
- **Validação Única e Silenciosa:** Execute `"__PYTHON_BIN__" .alethe/validate.py` (saída completa gravada em `.alethe/last-run.log`; em caso de falha exibe apenas as **últimas 30 linhas**).
__DOMAIN_RULES__

__AUTO_TRIGGER__
"""
        .replace("__PROJECT_KIND__", project_kind)
        .replace("__PYTHON_BIN__", python_bin)
        .replace("__DOMAIN_RULES__", domain_rules_gemini)
        .replace("__AUTO_TRIGGER__", auto_trigger_rule)
    )

    config_yaml = (
        r"""provider: "antigravity"

session:
  auto_compact_tokens: 400000
  flush_context_after_wave: true
  preserve_system_prefix: true

models:
  planner:
    model: "gemini-4-hydrogen"
    thinking_level: "medium"
    fallback_thinking_level: "high"
    prompt_file: ".alethe/prompts/planner-agy.md"
  executor:
    model: "gemini-4-hydrogen"
    thinking_level: "none"
    prompt_file: ".alethe/prompts/executor-agy.md"

orchestrator:
  mode: "sequential_waves"
  parallelism: false
  max_wave_retries: 1
  handoff_dir: ".alethe/waves"
  plan_file: ".alethe/waves/current-plan.md"
  context_file: ".alethe/waves/wave-context.md"
  log_file: ".alethe/last-run.log"
  validation_script: ".alethe/validate.py"
  validation_commands: __VALIDATION_JSON__

swarm:
  enabled: false
  max_workers: 0

memory:
  plugin: "elephant-goldfish-model"
  elephant_file: ".alethe/elephant-state.md"
  max_elephant_tokens: 800
  goldfish_clean_slate: true
  auto_distill_on_commit: false
  purge_waves_on_success: true

discovery:
  graphify_cache: "graphify-out/graph.json"
  query_helper: '"__PYTHON_BIN__" .alethe/query_graph.py'
  update_command: '"__PYTHON_BIN__" -m graphify update .'
  init_command: '"__PYTHON_BIN__" -m graphify extract . --code-only'
  exclude_dirs:
    - "node_modules"
    - "dist"
    - "logs"
    - ".git"
    - ".quasar"
  mcp_classifier: "JEV"
  protected_mcps:
    - "JEV"
"""
        .replace("__PYTHON_BIN__", python_bin)
        .replace("__VALIDATION_JSON__", json.dumps(validation_cmds, ensure_ascii=False))
    )

    topology_block = (
        "## Topologia & Stack Detectada\n"
        f"- **Estrutura:** {ws_note}\n"
        f"- **Tecnologias:** {stack_str}\n"
        f"- **Validação Padrão:** `\"{python_bin}\" .alethe/validate.py` → {' ; '.join(validation_cmds)}\n"
        "- **Grafo Local:** Cache AST em `graphify-out/graph.json` (consulta via `.alethe/query_graph.py`)."
    )

    planner_prompt = (
        r"""Você é o **Planner** (`gemini-4-hydrogen`, `thinking_level: medium`).
Gere um plano mínimo de edição em `.alethe/waves/current-plan.md` sem implementar código.

### Regras de Economia
1. Leia `.alethe/elephant-state.md` e `.alethe/waves/wave-context.md` (se existir).
__SKILL_LINE__
2. Consulte `"__PYTHON_BIN__" .alethe/query_graph.py <simbolo_ou_tabela>` (e busca textual exata caso seja nome de tabela SQL/Prisma). Nunca leia `graphify-out` bruto.
3. Leia apenas os trechos indispensáveis dos arquivos impactados.
4. Grave `.alethe/waves/current-plan.md` no formato exato abaixo e encerre:

__FENCE__markdown
# Plano da Onda
## Objetivo
<1 frase>

## Arquivos Alvo
1. `__TARGET_EXAMPLE__` (linhas X-Y) — <descrição exata da mudança, preview do diff e tipos>

## Validação Única
`"__PYTHON_BIN__" .alethe/validate.py`
__FENCE__
"""
        .replace("__PYTHON_BIN__", python_bin)
        .replace("__SKILL_LINE__", skill_line)
        .replace("__TARGET_EXAMPLE__", target_example)
        .replace("__FENCE__", fence)
    )

    executor_prompt = (
        r"""Você é o **Executor Goldfish** (`gemini-4-hydrogen`, `thinking_level: none`).
Execute exclusivamente `.alethe/waves/current-plan.md` seguindo `.alethe/elephant-state.md`.

### Regras de Economia
1. Leia apenas os `Arquivos Alvo` listados no plano.
2. Aplique todos os diffs cirúrgicos em lote antes de rodar qualquer comando (nunca reescreva arquivos inteiros).
3. Rode uma única vez: `"__PYTHON_BIN__" .alethe/validate.py` (nunca use `&&` no PowerShell).
   - `VALIDACAO OK`: expurgue `.alethe/waves/current-plan.md` e `.alethe/waves/wave-context.md`, imprima `[GRAPHIFY + ALETHE + SWARM + JEV + ELEPHANT-GOLDFISH-MODEL VALIDATION (AGY): OK]` e encerre.
   - Falha: leia apenas as **últimas 30 linhas** exibidas de `.alethe/last-run.log`, corrija pontualmente e revalide (máximo 1 tentativa).
"""
        .replace("__PYTHON_BIN__", python_bin)
    )

    agy_route_thinking_hook = r"""from __future__ import annotations

import json
from pathlib import Path
import sys

APPROVAL_KEYWORDS = (
    "autorizado",
    "aprovado",
    "pode executar",
    "pode aplicar",
    "execute",
    "executar",
    "prosseguir",
    "confirmo",
)


def update_agy_thinking_level(level: str) -> None:
    local_settings = Path(".gemini") / "settings.json"
    if not local_settings.is_file():
        return

    try:
        loaded = json.loads(local_settings.read_text(encoding="utf-8"))
        if not isinstance(loaded, dict):
            return
    except Exception:
        return

    if loaded.get("thinkingLevel") != level:
        loaded["thinkingLevel"] = level
        local_settings.write_text(
            json.dumps(loaded, indent=2, ensure_ascii=False) + "\n",
            encoding="utf-8",
            newline="\n",
        )


def main() -> None:
    raw = sys.stdin.read().strip()
    payload: dict[str, object] = {}
    if raw:
        try:
            loaded = json.loads(raw)
            if isinstance(loaded, dict):
                payload = loaded
        except Exception:
            payload = {}

    event = str(payload.get("hook_event_name", "BeforeAgent"))
    plan_exists = (Path(".alethe") / "waves" / "current-plan.md").is_file()

    if event in ("AfterAgent", "Stop"):
        if not plan_exists:
            update_agy_thinking_level("medium")
        print(json.dumps({"decision": "allow"}))
        return

    prompt = str(payload.get("prompt", "")).lower()
    is_approval = any(word in prompt for word in APPROVAL_KEYWORDS)

    if plan_exists and is_approval:
        update_agy_thinking_level("none")
        print(
            json.dumps(
                {
                    "decision": "allow",
                    "hookSpecificOutput": {
                        "hookEventName": event,
                        "additionalContext": (
                            "FASE EXECUTE ATIVA (thinkingLevel='none'): "
                            "Aplique imediatamente os diffs cirúrgicos descritos em .alethe/waves/current-plan.md "
                            "seguindo .alethe/prompts/executor-agy.md, sem reanalisar o repositório, "
                            "rode a validação única e expurgue .alethe/waves/ ao concluir."
                        ),
                    },
                },
                ensure_ascii=False,
            )
        )
    else:
        update_agy_thinking_level("medium")
        print(json.dumps({"decision": "allow"}))


if __name__ == "__main__":
    main()
"""

    auto_rule_md = (
        r"""---
trigger: always_on
description: Aciona automaticamente JEV, Elephant, Graphify AST e Planejamento Cirúrgico em qualquer prompt natural
---

# Regra Permanente de Engenharia de Contexto

Esta regra aplica-se automaticamente a **todas** as mensagens enviadas pelo usuário no `agy`:

1. **Triagem e Estado Permanente:**
   - Acione o MCP **JEV** para classificar a intenção e o escopo técnico da solicitação.
   - Leia `.alethe/elephant-state.md` para carregar as invariantes do projeto.
__SKILL_LINE__
2. **Descoberta Estrutural sem Leitura Bruta:**
   - Execute `"__PYTHON_BIN__" -m graphify update .` (ou `"__PYTHON_BIN__" -m graphify extract . --code-only` se `graphify-out/graph.json` ainda não existir).
   - Consulte `"__PYTHON_BIN__" .alethe/query_graph.py <termo>` para cada símbolo, tabela, componente ou módulo mencionado. Nunca leia JSONs brutos de `graphify-out`.
   - Se a tarefa envolver tabelas SQL ou schemas Prisma, execute também busca textual pontual pelo identificador exato da tabela ignorando `node_modules`, `dist`, `logs`, `.git`, `.quasar`, `graphify-out` e `.alethe`.
3. **Plano Cirúrgico e Portão de Aprovação:**
   - Mapeie os contratos reais (campos, relações, DTOs Zod, tipos, props/emits) e grave o plano detalhado em `.alethe/waves/current-plan.md`.
   - **Se o usuário solicitar plano e aprovação** (ex.: *"crie um plano cirúrgico"*, *"mostre o plano completo"*, *"aguarde a minha aprovação"*): exiba o plano completo no chat (arquivos, linhas, contratos e diff proposto) e **interrompa imediatamente a execução aguardando aprovação**.
   - **Se o usuário autorizar ou pedir execução direta:** aplique os diffs cirúrgicos em lote sem reanalisar o repositório, valide com `__VALIDATE_CMD__` (lendo apenas as últimas 30 linhas em caso de erro), expurgue `.alethe/waves/` e imprima `[GRAPHIFY + ALETHE + SWARM + JEV + ELEPHANT-GOLDFISH-MODEL VALIDATION (AGY): OK]`.
"""
        .replace("__PYTHON_BIN__", python_bin)
        .replace("__VALIDATE_CMD__", validate_cmd_str)
        .replace("__SKILL_LINE__", skill_line)
    )

    onda_workflow_md = r"""---
description: Atalho opcional para executar uma onda completa (JEV + Elephant + Graphify + Plano/Execução)
---

Siga integralmente `.agents/rules/engenharia-contexto.md` e `.alethe/elephant-state.md` para processar a solicitação do usuário.
"""

    query_graph_py = r"""from __future__ import annotations

import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent


def main() -> None:
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

    if len(sys.argv) < 2:
        print("Uso: python .alethe/query_graph.py <termo>")
        sys.exit(1)

    term = sys.argv[1].lower()
    graph_file = ROOT / "graphify-out" / "graph.json"
    if not graph_file.is_file():
        print("Cache graphify-out/graph.json não encontrado. Execute: python -m graphify extract . --code-only")
        sys.exit(0)

    try:
        data = json.loads(graph_file.read_text(encoding="utf-8"))
    except Exception as exc:
        print(f"Erro ao ler graph.json: {exc}")
        sys.exit(1)

    nodes = data.get("nodes", []) if isinstance(data, dict) else []
    edges = (data.get("links", []) + data.get("edges", [])) if isinstance(data, dict) else []

    matched_ids: set[str] = set()
    node_matches: list[str] = []
    edge_matches: list[str] = []

    for node in nodes:
        if not isinstance(node, dict):
            continue
        serialized = json.dumps(node, ensure_ascii=False)
        if term in serialized.lower():
            node_id = str(node.get("id", ""))
            if node_id:
                matched_ids.add(node_id)
            if len(node_matches) < 12:
                compact = {
                    k: node[k]
                    for k in ("id", "label", "type", "file", "source_file", "line")
                    if k in node
                }
                node_matches.append(json.dumps(compact or node, ensure_ascii=False)[:220])

    for edge in edges:
        if not isinstance(edge, dict):
            continue
        src = str(edge.get("source", ""))
        tgt = str(edge.get("target", ""))
        serialized = json.dumps(edge, ensure_ascii=False)
        if src in matched_ids or tgt in matched_ids or term in serialized.lower():
            if len(edge_matches) < 18:
                compact = {
                    k: edge[k]
                    for k in ("source", "target", "relation", "type", "label")
                    if k in edge
                }
                edge_matches.append(json.dumps(compact or edge, ensure_ascii=False)[:220])

    if not node_matches and not edge_matches:
        print(f"Nenhuma referência AST encontrada para '{term}'.")
        return

    if node_matches:
        print(f"Nós AST ({len(node_matches)}):")
        for line in node_matches:
            print(f"- {line}")

    if edge_matches:
        print(f"Dependências/Arestas AST ({len(edge_matches)}):")
        for line in edge_matches:
            print(f"- {line}")


if __name__ == "__main__":
    main()
"""

    validate_py = (
        r"""from __future__ import annotations

from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parent.parent
LOG = ROOT / ".alethe" / "last-run.log"
COMMANDS: list[str] = __COMMANDS_JSON__
TIMEOUT_S = __TIMEOUT__
TAIL = 30


def main() -> int:
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

    LOG.parent.mkdir(parents=True, exist_ok=True)
    ok = True
    with LOG.open("w", encoding="utf-8", newline="\n") as log:
        for cmd in COMMANDS:
            log.write(f"$ {cmd}\n")
            log.flush()
            try:
                code = subprocess.run(
                    cmd, cwd=ROOT, shell=True, stdout=log, stderr=subprocess.STDOUT, timeout=TIMEOUT_S
                ).returncode
            except subprocess.TimeoutExpired:
                log.write("TIMEOUT\n")
                code = 124
            log.write(f"[exit {code}]\n\n")
            log.flush()
            if code != 0:
                ok = False
                break

    if ok:
        print("VALIDACAO OK")
        return 0

    lines = LOG.read_text(encoding="utf-8", errors="replace").splitlines()
    print(f"VALIDACAO FALHOU — últimas {TAIL} linhas de .alethe/last-run.log:")
    print("\n".join(lines[-TAIL:]))
    return 1


if __name__ == "__main__":
    sys.exit(main())
"""
        .replace("__COMMANDS_JSON__", json.dumps(validation_cmds, ensure_ascii=False))
        .replace("__TIMEOUT__", str(VALIDATION_TIMEOUT_S))
    )

    run_wave_ps1 = (
        r"""param(
    [Parameter(Mandatory = $false)]
    [string]$Task = "",

    [Parameter(Mandatory = $false)]
    [string]$Target = "",

    [Parameter(Mandatory = $false)]
    [ValidateSet("plan", "execute")]
    [string]$Phase = "plan"
)

$ErrorActionPreference = "Stop"
$PythonBin = "__PYTHON_BIN__"
$LocalSettings = ".gemini/settings.json"
Set-Location (Split-Path -Parent $PSScriptRoot)

function Set-ThinkingLevel {
    param([string]$Level)
    if (Test-Path $LocalSettings) {
        $cfg = Get-Content $LocalSettings -Raw -Encoding UTF8 | ConvertFrom-Json
        $cfg.thinkingLevel = $Level
        $json = $cfg | ConvertTo-Json -Depth 10
        [System.IO.File]::WriteAllText((Resolve-Path $LocalSettings).Path, $json + "`n", [System.Text.UTF8Encoding]::new($false))
    }
}

New-Item -ItemType Directory -Force -Path ".alethe/waves" | Out-Null

if ($Phase -eq "execute") {
    if (-not (Test-Path ".alethe/waves/current-plan.md")) {
        Write-Host "ERRO: .alethe/waves/current-plan.md não encontrado. Execute primeiro a fase -Phase plan." -ForegroundColor Red
        exit 1
    }
    Set-ThinkingLevel -Level "none"
    $ExecPrompt = "Leia .alethe/elephant-state.md e .alethe/waves/current-plan.md. Execute rigorosamente conforme .alethe/prompts/executor-agy.md com validação única."
    try { Set-Clipboard -Value $ExecPrompt } catch {}
    Write-Host "[FASE EXECUTE] thinkingLevel travado em 'none' no .gemini/settings.json." -ForegroundColor Green
    Write-Host "Prompt de execução copiado para a área de transferência:" -ForegroundColor Cyan
    Write-Host $ExecPrompt
    exit 0
}

if ([string]::IsNullOrWhiteSpace($Task)) {
    Write-Host "ERRO: Informe -Task para iniciar a fase de planejamento." -ForegroundColor Red
    exit 1
}

Remove-Item -Path ".alethe/waves/current-plan.md" -ErrorAction SilentlyContinue
Remove-Item -Path ".alethe/last-run.log" -ErrorAction SilentlyContinue

if (Test-Path "graphify-out/graph.json") {
    & $PythonBin -m graphify update . 2>$null | Out-Null
} else {
    & $PythonBin -m graphify extract . --code-only 2>$null | Out-Null
}

$AstSummary = "Sem alvo AST específico informado."
if (-not [string]::IsNullOrWhiteSpace($Target)) {
    $AstOutput = & $PythonBin .alethe/query_graph.py $Target 2>&1
    $AstSummary = ($AstOutput -join "`n")
}

$WaveContext = @"
# Contexto Pré-Filtrado da Onda (Goldfish)
## Tarefa Solicitada
$Task

## Alvo Principal
$Target

## Subgrafo AST Relevante (Graphify)
$AstSummary
"@

$ContextFullPath = Join-Path (Get-Location) ".alethe/waves/wave-context.md"
[System.IO.File]::WriteAllText($ContextFullPath, $WaveContext + "`n", [System.Text.UTF8Encoding]::new($false))

Set-ThinkingLevel -Level "medium"
$PlanPrompt = "Leia .alethe/elephant-state.md e .alethe/waves/wave-context.md. Siga .alethe/prompts/planner-agy.md e grave apenas .alethe/waves/current-plan.md."

try { Set-Clipboard -Value $PlanPrompt } catch {}
Write-Host "[FASE PLAN] thinkingLevel travado em 'medium' e subgrafo AST filtrado em .alethe/waves/wave-context.md." -ForegroundColor Green
Write-Host "1. Cole no agy para gerar o plano:" -ForegroundColor Cyan
Write-Host "   $PlanPrompt"
Write-Host "2. Após gerar o plano, rode para alternar para thinking='none':" -ForegroundColor Yellow
Write-Host "   .\.alethe\run_wave.ps1 -Phase execute"
"""
        .replace("__PYTHON_BIN__", python_bin)
    )

    post_commit_hook = (
        r"""#!/usr/bin/env bash
PYTHON_BIN="__PYTHON_BIN__"

if [ -x "$PYTHON_BIN" ]; then
  if [ -f "graphify-out/graph.json" ]; then
    "$PYTHON_BIN" -m graphify update . >/dev/null 2>&1 || true
  else
    "$PYTHON_BIN" -m graphify extract . --code-only >/dev/null 2>&1 || true
  fi

  "$PYTHON_BIN" - <<'PY'
from pathlib import Path
import subprocess

state_path = Path(".alethe/elephant-state.md")
if state_path.is_file():
    msg = subprocess.check_output(["git", "log", "-1", "--pretty=- %h: %s"], text=True, encoding="utf-8").strip()
    lines = state_path.read_text(encoding="utf-8").splitlines()
    header = "## Últimos Commits (Auto-atualizado via Git Hook)"
    if header in lines:
        idx = lines.index(header)
        prefix = lines[: idx + 1]
        commits = [l for l in lines[idx + 1 :] if l.startswith("- ")]
        commits = ([msg] + [c for c in commits if c != msg])[:5]
        merged = "\n".join(prefix + commits) + "\n"
        if len(merged) > 3000:
            merged = "\n".join(prefix + commits[:2]) + "\n"
        state_path.write_text(merged, encoding="utf-8", newline="\n")
PY
fi
"""
        .replace("__PYTHON_BIN__", python_bin)
    )

    agy_install_res = subprocess.run(
        [sys.executable, "-m", "graphify", "antigravity", "install"],
        cwd=root,
        capture_output=True,
        text=True,
        check=False,
    )

    gemini_status = write_managed(root / "GEMINI.md", gemini_md, backup_dir)

    write_lf(root / ".agents" / "rules" / "engenharia-contexto.md", auto_rule_md)
    write_lf(root / ".agents" / "workflows" / "onda.md", onda_workflow_md)
    write_lf(root / ".gemini" / "hooks" / "route_thinking.py", agy_route_thinking_hook)

    elephant_state_path = root / ".alethe" / "elephant-state.md"
    elephant_status = ensure_elephant_state(
        elephant_state_path, topology_block, elephant_invariants, project_kind, backup_dir
    )
    write_lf(root / ".alethe" / "config.yaml", config_yaml)
    write_lf(root / ".alethe" / "prompts" / "planner-agy.md", planner_prompt)
    write_lf(root / ".alethe" / "prompts" / "executor-agy.md", executor_prompt)
    write_lf(root / ".alethe" / "query_graph.py", query_graph_py)
    write_lf(root / ".alethe" / "validate.py", validate_py)
    write_lf(root / ".alethe" / "run_wave.ps1", run_wave_ps1)
    (root / ".alethe" / "waves").mkdir(parents=True, exist_ok=True)

    route_hook_cmd = f'"{python_bin}" .gemini/hooks/route_thinking.py'

    local_settings_path, kept_local_mcps, disabled_local_mcps = configure_settings_json(
        root / ".gemini" / "settings.json",
        backup_dir=backup_dir,
        prune_idle_mcps=True,
        route_hook_cmd=route_hook_cmd,
    )
    global_settings_path, kept_settings_mcps, disabled_settings_mcps = configure_settings_json(
        global_settings,
        backup_dir=backup_dir,
        prune_idle_mcps=True,
        route_hook_cmd=None,
    )
    kept_antigravity_mcps, disabled_antigravity_mcps = protect_antigravity_mcp_configs(
        backup_dir=backup_dir,
        prune_idle_mcps=True,
    )

    all_kept_mcps = sorted(set(kept_local_mcps + kept_settings_mcps + kept_antigravity_mcps))
    all_disabled_mcps = sorted(set(disabled_local_mcps + disabled_settings_mcps + disabled_antigravity_mcps))

    git_dir = root / ".git"
    hook_installed = False
    if git_dir.is_dir():
        hook_path = git_dir / "hooks" / "post-commit"
        backup_file(hook_path, backup_dir)
        write_lf(hook_path, post_commit_hook)
        try:
            current_mode = hook_path.stat().st_mode
            hook_path.chmod(current_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
        except OSError:
            pass
        hook_installed = True

    update_gitignore(root)

    graph_json = root / "graphify-out" / "graph.json"
    if graph_json.is_file():
        graphify_cmd = [sys.executable, "-m", "graphify", "update", "."]
        graphify_action = "Atualizado incrementalmente (update)"
    else:
        graphify_cmd = [sys.executable, "-m", "graphify", "extract", ".", "--code-only"]
        graphify_action = "Indexado inicialmente via AST local (extract --code-only)"

    graphify_res = subprocess.run(
        graphify_cmd,
        cwd=root,
        capture_output=True,
        text=True,
        check=False,
    )

    required_files = [
        root / "GEMINI.md",
        root / "SKILL-BACKEND.md",
        root / "SKILL-FRONTEND.md",
        root / ".graphifyignore",
        root / ".agents" / "rules" / "engenharia-contexto.md",
        root / ".agents" / "workflows" / "onda.md",
        root / ".gemini" / "hooks" / "route_thinking.py",
        root / ".alethe" / "config.yaml",
        elephant_state_path,
        root / ".alethe" / "prompts" / "planner-agy.md",
        root / ".alethe" / "prompts" / "executor-agy.md",
        root / ".alethe" / "query_graph.py",
        root / ".alethe" / "validate.py",
        root / ".alethe" / "run_wave.ps1",
        local_settings_path,
        global_settings_path,
    ]
    missing = [p.as_posix() for p in required_files if not p.is_file() or p.stat().st_size == 0]
    if missing:
        print(f"ERRO: Arquivos ausentes ou vazios: {missing}", file=sys.stderr)
        sys.exit(1)

    for check_file in required_files:
        text = check_file.read_text(encoding="utf-8")
        for token in (
            "__PROJECT_KIND__",
            "__PYTHON_BIN__",
            "__VALIDATE_CMD__",
            "__VALIDATION_JSON__",
            "__COMMANDS_JSON__",
            "__TIMEOUT__",
            "__DOMAIN_RULES__",
            "__SKILL_LINE__",
            "__TARGET_EXAMPLE__",
            "__AUTO_TRIGGER__",
            "__FENCE__",
        ):
            if token in text:
                print(f"ERRO: Placeholder não substituído ({token}) em {check_file}", file=sys.stderr)
                sys.exit(1)

    for py_file in ("query_graph.py", "validate.py"):
        py_compile.compile(str(root / ".alethe" / py_file), doraise=True)
    py_compile.compile(str(root / ".gemini" / "hooks" / "route_thinking.py"), doraise=True)

    hook_smoke_test = subprocess.run(
        [sys.executable, str(root / ".gemini" / "hooks" / "route_thinking.py")],
        input='{"hook_event_name":"BeforeAgent","prompt":"analise componente"}',
        cwd=root,
        capture_output=True,
        text=True,
        check=False,
    )
    if hook_smoke_test.returncode != 0:
        print(f"ERRO no route_thinking.py do agy: {hook_smoke_test.stderr}", file=sys.stderr)
        sys.exit(1)

    smoke_test = subprocess.run(
        [sys.executable, str(root / ".alethe" / "query_graph.py"), "route"],
        cwd=root,
        capture_output=True,
        text=True,
        check=False,
    )
    if smoke_test.returncode != 0:
        print(f"ERRO no query_graph.py: {smoke_test.stderr}", file=sys.stderr)
        sys.exit(1)

    print(f"=== SETUP DE ENGENHARIA DE CONTEXTO AGY ({project_kind.upper()}) VALIDADO ===")
    print(f" 1. Topologia detectada : {ws_note} | Stack: {stack_str}")
    print(f" 2. Validação padrão    : .alethe/validate.py → {' ; '.join(validation_cmds)}")
    print(f" 3. Skills de Domínio   : SKILL-BACKEND.md ({skills_report['SKILL-BACKEND.md']}) | SKILL-FRONTEND.md ({skills_report['SKILL-FRONTEND.md']})")
    print(f" 4. Obsoletos removidos : {removed_obsolete if removed_obsolete else ['nenhum']} (backups em .alethe/backups/)")
    print(f" 5. Elephant State      : {elephant_status}")
    print(f" 6. GEMINI.md           : {gemini_status}")
    print(f" 7. Antigravity Nativo  : {'Regra always_on + Hook route_thinking (BeforeAgent/AfterAgent) + Graphify instalados' if agy_install_res.returncode == 0 else 'Regra always_on + Hook route_thinking criados'}")
    print(f" 8. CLI Local & Global  : {local_settings_path} e {global_settings_path} (autocompact=400k, model=gemini-4-hydrogen)")
    print(f" 9. MCPs Blindados (ON) : {all_kept_mcps if all_kept_mcps else ['JEV (verifique nome em mcp_config.json)']}")
    print(f"10. MCPs Pausados (OFF) : {all_disabled_mcps if all_disabled_mcps else ['nenhum']}")
    print(f"11. Graphify 0.9.91 AST : {graphify_action if graphify_res.returncode == 0 else 'Aviso: verifique graphifyy neste Python'} ({python_bin})")
    print(f"12. Git Hook post-commit: {'Ativo (com teto <= 800 tokens)' if hook_installed else 'Ignorado (sem pasta .git)'}")
    print("\nPronto! Abra o agy e cole seu prompt natural: o hook alterna thinkingLevel automaticamente entre 'medium' (plano) e 'none' (execução).")


if __name__ == "__main__":
    main()