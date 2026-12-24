r''' python .\setup_alethe_economy_claude.py [--executor-model sonnet] [--compact-window 200000]
                                          [--no-prune-mcp] [--skip-global] [--import-jev-from-antigravity]
    python .\setup_alethe_economy_claude.py --restore-mcp

Configura o projeto atual (master-intra-saas) para o Claude Code com Opus 5.5 em effort medium,
recria SKILL-BACKEND.md e SKILL-FRONTEND.md com backup prévio em .alethe/backups/ e remove
configurações obsoletas.

Feche o Claude Code antes de rodar: ele reescreve ~/.claude.json enquanto está aberto.
'''

from __future__ import annotations

import argparse
from datetime import datetime
import json
import os
from pathlib import Path
import py_compile
import shutil
import stat
import subprocess
import sys


MODEL_ID = "claude-opus-5-5"
MAIN_EFFORT = "medium"
PLANNER_EFFORT = "medium"
PLANNER_DEEP_EFFORT = "high"
EXECUTOR_EFFORT = "low"
DEFAULT_COMPACT_WINDOW = 200_000
MIN_COMPACT_WINDOW = 100_000
BASH_OUTPUT_CHARS = "15000"
VALIDATION_TIMEOUT_S = 900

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
NOISY_DIRS = ("node_modules", "dist", "logs", ".quasar", "graphify-out", "coverage")
VALIDATION_PRIORITY = ("typecheck", "type-check", "check-types", "vue-tsc", "build")
SKILL_FILES = ("SKILL-BACKEND.md", "SKILL-FRONTEND.md", "AGENTS.md")

IMPORT_LINE = "@.alethe/CLAUDE.alethe.md"
TOPO_START = "<!-- alethe:topologia:inicio -->"
TOPO_END = "<!-- alethe:topologia:fim -->"
STAMP = datetime.now().strftime("%Y%m%d_%H%M%S")


def write_lf(path: Path, content: str) -> None:
    """Grava arquivo em UTF-8 sem BOM e com quebra de linha LF."""
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="\n") as f:
        f.write(content.strip() + "\n")


def backup_file(path: Path, backup_dir: Path | None = None) -> Path | None:
    if not path.is_file():
        return None
    target_dir = backup_dir or path.parent
    target_dir.mkdir(parents=True, exist_ok=True)
    bak = target_dir / f"{path.name}.bak_{STAMP}"
    shutil.copy2(path, bak)
    return bak


def write_managed(path: Path, content: str, backup_dir: Path) -> str:
    """Grava um arquivo gerado pelo setup; faz backup só se já existia com conteúdo diferente."""
    new = content.strip() + "\n"
    if path.is_file():
        current = path.read_text(encoding="utf-8", errors="replace").replace("\r\n", "\n")
        if current == new:
            return "inalterado"
        backup_file(path, backup_dir)
        write_lf(path, content)
        return "recriado (backup salvo)"
    write_lf(path, content)
    return "criado"


def load_json(path: Path) -> dict[str, object]:
    """Lê JSON. Aborta em JSON inválido para nunca sobrescrever configurações do usuário com {}."""
    if not path.is_file():
        return {}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except Exception as exc:
        raise SystemExit(f"ERRO: {path} não é um JSON válido ({exc}). Corrija o arquivo e rode o setup de novo.")
    return data if isinstance(data, dict) else {}


def save_json(path: Path, data: dict[str, object]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
        f.write("\n")


def as_dict(value: object) -> dict[str, object]:
    return dict(value) if isinstance(value, dict) else {}


def merge_list(target: dict[str, object], key: str, values: list[str]) -> None:
    current = [v for v in target.get(key, [])] if isinstance(target.get(key), list) else []
    for value in values:
        if value not in current:
            current.append(value)
    target[key] = current


def remove_from_list(target: dict[str, object], key: str, values: list[str]) -> list[str]:
    current = target.get(key)
    if not isinstance(current, list):
        return []
    removed = [v for v in current if v in values]
    target[key] = [v for v in current if v not in values]
    return removed


def claude_home() -> Path:
    custom = os.environ.get("CLAUDE_CONFIG_DIR")
    return Path(custom).expanduser() if custom else Path.home() / ".claude"


def claude_json_path() -> Path:
    custom = os.environ.get("CLAUDE_CONFIG_DIR")
    return Path(custom).expanduser() / ".claude.json" if custom else Path.home() / ".claude.json"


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

    claude_local = root / "CLAUDE.local.md"
    if claude_local.is_file():
        backup_file(claude_local, backup_dir)
        claude_local.unlink()
        removed_obsolete.append("CLAUDE.local.md")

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

    for stray_bak in sorted(root.glob("*.bak_*")):
        if stray_bak.is_file():
            dest = backup_dir / stray_bak.name
            if dest.exists():
                stray_bak.unlink()
            else:
                shutil.move(str(stray_bak), str(dest))
            removed_obsolete.append(f"{stray_bak.name} -> .alethe/backups/")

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


def is_protected_mcp(name: str, cfg: object, keywords: tuple[str, ...]) -> bool:
    """Identifica o MCP JEV (e variantes JHAM/NLI/server.py) para mantê-lo sempre ativo."""
    haystack = f"{name} {json.dumps(cfg, ensure_ascii=False)}".lower()
    return any(key in haystack for key in keywords)


def detect_project_profile(root: Path) -> dict[str, object]:
    """Inspeciona package.json da raiz e subprojetos (subpastas com package.json, apps/*, packages/*)."""
    pkg_files: list[Path] = []
    if (root / "package.json").is_file():
        pkg_files.append(root / "package.json")

    excluded_set = set(EXCLUDED_SCAN_DIRS)
    for child in sorted(root.iterdir()):
        if not child.is_dir() or child.name in excluded_set or child.name.startswith("."):
            continue
        if (child / "package.json").is_file():
            pkg_files.append(child / "package.json")
        if child.name in ("apps", "packages"):
            pkg_files.extend(sorted(child.glob("*/package.json")))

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
                deps.update(k.lower() for k in block)

        scripts = as_dict(data.get("scripts"))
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
    for dep_names, tag in (
        (("fastify",), "Fastify"),
        (("zod",), "Zod"),
        (("prisma", "@prisma/client"), "Prisma ORM"),
        (("vue",), "Vue 3 (Composition API)"),
        (("quasar",), "Quasar"),
        (("pinia",), "Pinia"),
        (("tailwindcss",), "Tailwind CSS"),
        (("typescript",), "TypeScript Strict"),
    ):
        if any(d in deps for d in dep_names):
            stack_tags.append(tag)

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
        "workspaces": workspaces,
        "stack": ", ".join(stack_tags) if stack_tags else "TypeScript / Node.js / Vue 3",
        "validation_cmds": validation_cmds,
    }


def deny_rules() -> list[str]:
    rules: list[str] = [
        "Read(graphify-out/**)",
        "Bash(npm run build:dev*)",
        "Bash(npm run build:homolog*)",
    ]
    for d in NOISY_DIRS:
        rules.append(f"Read(./{d}/**)")
        rules.append(f"Read(./**/{d}/**)")
    rules += ["Read(./.env)", "Read(./.env.*)", "Read(./**/.env)", "Read(./**/.env.*)"]
    return rules


def ensure_hook_command(hooks_root: dict[str, object], event_name: str, command_str: str) -> None:
    """Registra um comando de hook no evento especificado sem duplicar entradas existentes."""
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
            "hooks": [
                {
                    "type": "command",
                    "command": command_str,
                }
            ]
        }
    )
    hooks_root[event_name] = event_entries


def configure_project_settings(
    root: Path,
    python_bin: str,
    compact_window: int,
    backup_dir: Path,
) -> Path:
    """.claude/settings.json (compartilhado): modelo, effort, autocompact, hooks e bloqueios de leitura."""
    path = root / ".claude" / "settings.json"
    settings = load_json(path)
    backup_file(path, backup_dir)

    settings.setdefault("$schema", "https://json.schemastore.org/claude-code-settings.json")
    settings["model"] = MODEL_ID
    settings["effortLevel"] = MAIN_EFFORT
    settings["autoCompactEnabled"] = True

    model_settings = as_dict(settings.get("modelSettings"))
    entry = as_dict(model_settings.get(MODEL_ID))
    entry["effortLevel"] = MAIN_EFFORT
    entry["autoCompactWindow"] = compact_window
    model_settings[MODEL_ID] = entry
    settings["modelSettings"] = model_settings

    env = as_dict(settings.get("env"))
    env.pop("CLAUDE_CODE_EFFORT_LEVEL", None)
    env.update({
        "CLAUDE_CODE_AUTO_COMPACT_WINDOW": str(compact_window),
        "BASH_MAX_OUTPUT_LENGTH": BASH_OUTPUT_CHARS,
        "CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS": "0",
        "CLAUDE_CODE_DISABLE_AUTO_MEMORY": "1",
    })
    settings["env"] = env

    qpy = f'"{python_bin}"'
    permissions = as_dict(settings.get("permissions"))
    merge_list(permissions, "allow", [
        f"Bash({qpy} .alethe/validate.py)",
        f"Bash({qpy} .alethe/query_graph.py *)",
        f"Bash({qpy} .alethe/wave.py *)",
        f"Bash({qpy} -m graphify update*)",
        f"Bash({qpy} -m graphify extract*)",
        "Edit(./.alethe/waves/**)",
    ])
    merge_list(permissions, "deny", deny_rules())
    settings["permissions"] = permissions

    hooks_block = as_dict(settings.get("hooks"))
    route_hook_cmd = f'"{python_bin}" .claude/hooks/route_thinking.py'
    ensure_hook_command(hooks_block, "UserPromptSubmit", route_hook_cmd)
    ensure_hook_command(hooks_block, "Stop", route_hook_cmd)
    settings["hooks"] = hooks_block

    save_json(path, settings)
    return path


def configure_user_settings(compact_window: int, backup_dir: Path) -> Path:
    """~/.claude/settings.json: Opus 5.5 + effort medium como padrão em qualquer projeto."""
    path = claude_home() / "settings.json"
    settings = load_json(path)
    backup_file(path, backup_dir)

    settings["model"] = MODEL_ID
    model_settings = as_dict(settings.get("modelSettings"))
    entry = as_dict(model_settings.get(MODEL_ID))
    entry["effortLevel"] = MAIN_EFFORT
    entry.setdefault("autoCompactWindow", compact_window)
    model_settings[MODEL_ID] = entry
    settings["modelSettings"] = model_settings

    save_json(path, settings)
    return path


def configure_local_settings(
    root: Path,
    keywords: tuple[str, ...],
    prune: bool,
    backup_dir: Path,
) -> tuple[Path, list[str], list[str]]:
    """.claude/settings.local.json: MAX_THINKING_TOKENS inicial e MCPs do .mcp.json (JEV ligado)."""
    path = root / ".claude" / "settings.local.json"
    settings = load_json(path)
    backup_file(path, backup_dir)

    env_block = as_dict(settings.get("env"))
    env_block.setdefault("MAX_THINKING_TOKENS", "10000")
    settings["env"] = env_block

    mcp_json = load_json(root / ".mcp.json")
    servers = as_dict(mcp_json.get("mcpServers"))
    kept: list[str] = []
    paused: list[str] = []
    for name, cfg in servers.items():
        if is_protected_mcp(name, cfg, keywords):
            kept.append(name)
        elif prune:
            paused.append(name)

    if kept:
        merge_list(settings, "enabledMcpjsonServers", kept)
        remove_from_list(settings, "disabledMcpjsonServers", kept)
    if paused:
        merge_list(settings, "disabledMcpjsonServers", paused)
        remove_from_list(settings, "enabledMcpjsonServers", paused)

    save_json(path, settings)
    return path, kept, paused


def find_project_key(projects: dict[str, object], root: Path) -> str | None:
    def norm(p: str) -> str:
        return os.path.normcase(os.path.normpath(p))

    target = norm(str(root.resolve()))
    for key in projects:
        if norm(key) == target:
            return key
    return None


def prune_claude_json_mcps(
    root: Path,
    keywords: tuple[str, ...],
    prune: bool,
) -> tuple[list[str], list[str], str | None, str]:
    """Pausa MCPs de escopo user/local apenas neste projeto (disabledMcpServers), mantendo o JEV ligado."""
    path = claude_json_path()
    data = load_json(path)
    if not data:
        return [], [], None, f"{path} não encontrado (abra o Claude Code uma vez)."

    projects = as_dict(data.get("projects"))
    key = find_project_key(projects, root)
    user_servers = as_dict(data.get("mcpServers"))
    local_servers = as_dict(as_dict(projects.get(key)).get("mcpServers")) if key else {}
    all_servers = {**user_servers, **local_servers}

    kept = [n for n, c in all_servers.items() if is_protected_mcp(n, c, keywords)]
    idle = [n for n in all_servers if n not in kept]

    if key is None:
        return kept, [], None, "projeto ainda não registrado em ~/.claude.json: abra `claude` nesta pasta uma vez e rode o setup de novo."

    project = as_dict(projects[key])
    changed = bool(remove_from_list(project, "disabledMcpServers", kept))
    disabled = project.get("disabledMcpServers") if isinstance(project.get("disabledMcpServers"), list) else []
    added = [n for n in idle if n not in disabled] if prune else []
    if added:
        merge_list(project, "disabledMcpServers", added)
        changed = True

    if changed:
        backup_file(path, claude_home() / "backups")
        projects[key] = project
        data["projects"] = projects
        save_json(path, data)
    return kept, added, key, ""


def import_jev_from_antigravity(keywords: tuple[str, ...]) -> list[str]:
    """Copia o JEV do Antigravity para o Claude Code em escopo local via `claude mcp add-json`."""
    sources = [
        Path.home() / ".gemini" / "antigravity" / "mcp_config.json",
        Path.home() / ".gemini" / "mcp_config.json",
        Path.home() / ".gemini" / "settings.json",
    ]
    claude_bin = shutil.which("claude")
    imported: list[str] = []
    for src in sources:
        try:
            servers = as_dict(load_json(src).get("mcpServers"))
        except SystemExit:
            continue
        for name, cfg in servers.items():
            if name in imported or not isinstance(cfg, dict) or not is_protected_mcp(name, cfg, keywords):
                continue
            url = cfg.get("serverUrl") or cfg.get("url") or cfg.get("httpUrl")
            if url:
                spec: dict[str, object] = {"type": "http", "url": url}
                if isinstance(cfg.get("headers"), dict):
                    spec["headers"] = cfg["headers"]
            else:
                spec = {"type": "stdio"}
                for field in ("command", "args", "env", "cwd"):
                    if field in cfg:
                        spec[field] = cfg[field]
            payload = json.dumps(spec, ensure_ascii=False)
            if not claude_bin:
                print(f"AVISO: `claude` não está no PATH. Rode: claude mcp add-json {name} '{payload}' --scope local")
                continue
            res = subprocess.run(
                [claude_bin, "mcp", "add-json", name, payload, "--scope", "local"],
                capture_output=True, text=True, check=False,
            )
            if res.returncode == 0:
                imported.append(name)
            else:
                print(f"AVISO: não consegui importar {name}: {(res.stderr or res.stdout).strip()[:300]}")
    return imported


def save_prune_state(root: Path, project_key: str | None, claude_json_added: list[str], mcpjson_added: list[str]) -> None:
    state_path = root / ".alethe" / "mcp-pruned.json"
    state = load_json(state_path)
    if project_key and claude_json_added:
        state["project_key"] = project_key
        merge_list(state, "claude_json", claude_json_added)
    if mcpjson_added:
        merge_list(state, "mcpjson", mcpjson_added)
    if state:
        save_json(state_path, state)


def restore_all_mcps(root: Path) -> None:
    """Reativa somente os MCPs que este setup pausou (registrados em .alethe/mcp-pruned.json)."""
    state_path = root / ".alethe" / "mcp-pruned.json"
    state = load_json(state_path)
    if not state:
        print("Nada a restaurar: .alethe/mcp-pruned.json não existe neste projeto.")
        return

    restored: list[str] = []
    names = [n for n in state.get("claude_json", []) if isinstance(n, str)]
    key = state.get("project_key")
    cj_path = claude_json_path()
    data = load_json(cj_path)
    projects = as_dict(data.get("projects"))
    if names and isinstance(key, str) and key in projects:
        project = as_dict(projects[key])
        removed = remove_from_list(project, "disabledMcpServers", names)
        if removed:
            backup_file(cj_path, claude_home() / "backups")
            projects[key] = project
            data["projects"] = projects
            save_json(cj_path, data)
            restored += [f"{n} (~/.claude.json)" for n in removed]

    mcpjson = [n for n in state.get("mcpjson", []) if isinstance(n, str)]
    local_path = root / ".claude" / "settings.local.json"
    local = load_json(local_path)
    if mcpjson and local:
        removed = remove_from_list(local, "disabledMcpjsonServers", mcpjson)
        if removed:
            save_json(local_path, local)
            restored += [f"{n} (.mcp.json)" for n in removed]

    state_path.unlink(missing_ok=True)
    print(f"MCPs reativados: {restored if restored else 'nenhum estava pausado'}")
    print("Reinicie o Claude Code para aplicar.")


def ensure_claude_md(root: Path, python_bin: str, backup_dir: Path) -> str:
    """Garante que CLAUDE.md importe @.alethe/CLAUDE.alethe.md e corrige /graphify scan legado."""
    claude_md = root / "CLAUDE.md"
    if not claude_md.is_file():
        write_lf(claude_md, f"# Instruções do projeto\n\n{IMPORT_LINE}\n")
        return "criado"

    raw = claude_md.read_text(encoding="utf-8", errors="replace")
    updated_lines: list[str] = []
    changed = False
    for line in raw.splitlines():
        if "/graphify scan" in line:
            updated_lines.append(f'     "{python_bin}" -m graphify extract . --code-only')
            changed = True
        else:
            updated_lines.append(line)

    merged = "\n".join(updated_lines).rstrip()
    if IMPORT_LINE not in merged:
        merged = f"{merged}\n\n{IMPORT_LINE}\n"
        changed = True
    else:
        merged = merged + "\n"

    if changed:
        backup_file(claude_md, backup_dir)
        write_lf(claude_md, merged)
        return "atualizado (import @.alethe/CLAUDE.alethe.md garantido)"
    return "já importava as regras"


def ensure_elephant_state(
    path: Path,
    topology_block: str,
    invariants_block: str,
    project_kind: str,
    backup_dir: Path,
) -> str:
    """Cria o elephant-state ou atualiza só o bloco de topologia, preservando invariantes e commits."""
    if not path.is_file():
        write_lf(path, f"""# Elephant State — Invariantes do Projeto ({project_kind})

{TOPO_START}
{topology_block}
{TOPO_END}

{invariants_block}

## Últimos Commits (Auto-atualizado via Git Hook)
- [Setup] Claude Code (Opus 5.5 · effort medium) + Alethe + Elephant-Goldfish + Graphify 0.9.91 + JEV + Hook Thinking.
""")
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
        ".alethe/mcp-pruned.json",
        ".claude/settings.local.json",
        "*.bak_*",
    ]
    existing = gitignore.read_text(encoding="utf-8") if gitignore.is_file() else ""
    lines = [line.strip() for line in existing.splitlines()]
    missing = [e for e in entries if e not in lines]
    if missing:
        prefix = existing.rstrip() + ("\n\n" if existing.strip() else "")
        write_lf(gitignore, prefix + "# Alethe & Claude Code runtime artifacts\n" + "\n".join(missing) + "\n")


RULES_MD = r"""# Alethe Economy — Claude Code (Opus 5.5 · effort medium · __PROJECT_KIND__)

## 1. Orçamento de contexto e roteamento assimétrico
- Contexto fixo = este arquivo + `.alethe/elephant-state.md`. Não importe outros arquivos aqui.
- **Roteamento Automático (`UserPromptSubmit` + `Stop`):**
  - Planejamento: `MAX_THINKING_TOKENS=10000` (`effort: medium`) para mapear dependências e gravar `.alethe/waves/current-plan.md`.
  - Execução: hook `.claude/hooks/route_thinking.py` zera `MAX_THINKING_TOKENS=0` ao detectar aprovação e aciona o subagente `alethe-executor` (`effort: low`, `omitClaudeMd: true`).
- Alterações de código: funciona tanto por **prompt natural** quanto via `/wave <tarefa>` ou `/onda <tarefa>` (Planner → Executor, sequencial). Uma onda por sessão; depois `/clear`.
- Não troque de modelo nem ligue/desligue MCP no meio de uma onda (preserva o *prompt cache*).
- Sem SWARM: no máximo 1 subagente por vez; agent teams desativado.

## 2. Descoberta Estrutural (`Graphify` v0.9.91) e Triagem (`JEV`)
- Nunca leia `graphify-out/` bruto nem varra diretórios: `"__PYTHON_BIN__" .alethe/query_graph.py <termo>`.
- O grafo AST é atualizado localmente, sem LLM:
  - Incremental: `"__PYTHON_BIN__" -m graphify update .`
  - Criação inicial (se `graphify-out/graph.json` não existir): `"__PYTHON_BIN__" -m graphify extract . --code-only`
- Ignore sempre `node_modules`, `dist`, `logs`, `.git` e `.quasar` (`.graphifyignore`).
- O MCP **JEV** é obrigatório e nunca deve ser desativado: use-o para classificar intenção e escopo antes de expandir a análise.
__SKILL_LINE__

## 3. Edição, Padrões e Validação Única
- Diffs cirúrgicos com `Edit`; proibido reescrever arquivos existentes inteiros. Use `Grep` antes de `Read` e leia só os trechos necessários.
- Agrupe as edições e valide uma única vez: `"__PYTHON_BIN__" .alethe/validate.py` (log completo em `.alethe/last-run.log`; em falha mostra só as últimas 30 linhas).
- No Windows, o Bash do Claude Code é Git Bash: prefira os scripts de `.alethe/` a encadear comandos.
__DOMAIN_RULES__

<!-- AUTO-CONTEXT-ENGINEERING-TRIGGER-CLAUDE -->
## 4. Gatilho Automático de Engenharia de Contexto (Prompt Natural)

Para **toda** solicitação recebida diretamente no Claude Code (mesmo sem usar `/wave` ou `/onda`), execute automaticamente este pipeline:

1. **Triagem & Memória Elephant:** Acione o MCP **JEV** para classificar a intenção. As invariantes de `.alethe/elephant-state.md` já estão no seu contexto (importadas no fim deste arquivo): não releia o arquivo.
2. **Pré-Filtragem Estrutural (`Graphify` AST + Busca Exata de Schema/SQL):**
   - Atualize o índice AST local (`"__PYTHON_BIN__" -m graphify update .`, ou `extract . --code-only` se `graphify-out/graph.json` não existir).
   - Consulte os símbolos, tabelas ou módulos envolvidos via `"__PYTHON_BIN__" .alethe/query_graph.py <termo>` sem ler JSONs brutos de `graphify-out`.
   - Quando a tarefa envolver tabelas SQL ou schemas Prisma, complemente com busca textual (`Grep`) pela string exata ignorando `node_modules`, `dist`, `logs`, `.git`, `.quasar`, `graphify-out`, `.alethe` e `.claude`.
3. **Planejamento Cirúrgico (`.alethe/waves/current-plan.md`):**
   - Delegue ao subagente `alethe-planner` (ou inspecione apenas os trechos indispensáveis) e grave o plano completo (arquivos, linhas e preview dos diffs) em `.alethe/waves/current-plan.md`.
4. **Regra de Aprovação vs. Execução Imediata:**
   - **Se o usuário pedir um plano e/ou solicitar aprovação explícita** (ex.: *"mostre o plano completo"*, *"aguarde a minha aprovação"*): exiba o plano completo no chat e **PARE imediatamente sem editar arquivos nem rodar comandos de modificação**.
   - **Se o usuário autorizar ou solicitar execução direta:** delegue a aplicação dos diffs ao subagente `alethe-executor`, valide com `"__PYTHON_BIN__" .alethe/validate.py`, rode `"__PYTHON_BIN__" .alethe/wave.py clean` e imprima `[GRAPHIFY + ALETHE + SWARM + JEV + ELEPHANT-GOLDFISH-MODEL VALIDATION (CLAUDE): OK]`.

<!-- Elephant: import relativo a este arquivo (.alethe/) -->
@elephant-state.md
"""

CLAUDE_AUTO_RULE_MD = r"""# Regra Permanente de Engenharia de Contexto (Claude Code)

Esta regra aplica-se automaticamente a **todas** as mensagens enviadas pelo usuário no Claude Code:

1. **Triagem e Estado Permanente:**
   - Acione o MCP **JEV** para classificar a intenção e o escopo técnico da solicitação.
   - As invariantes de `.alethe/elephant-state.md` já estão no contexto (importadas via CLAUDE.md): não releia o arquivo.
__SKILL_LINE__
2. **Descoberta Estrutural sem Leitura Bruta:**
   - Execute `"__PYTHON_BIN__" -m graphify update .` (ou `"__PYTHON_BIN__" -m graphify extract . --code-only` se `graphify-out/graph.json` ainda não existir).
   - Consulte `"__PYTHON_BIN__" .alethe/query_graph.py <termo>` para cada símbolo, tabela, componente ou módulo mencionado. Nunca leia JSONs brutos de `graphify-out`.
   - Se a tarefa envolver tabelas SQL ou schemas Prisma, execute também `Grep` pontual pelo identificador exato da tabela ignorando `node_modules`, `dist`, `logs`, `.git`, `.quasar`, `graphify-out`, `.alethe` e `.claude`.
3. **Plano Cirúrgico e Portão de Aprovação:**
   - Mapeie os contratos reais (campos, relações, DTOs Zod, tipos, props/emits) e grave o plano detalhado em `.alethe/waves/current-plan.md`.
   - **Se o usuário solicitar plano e aprovação** (ex.: *"crie um plano cirúrgico"*, *"mostre o plano completo"*, *"aguarde a minha aprovação"*): exiba o plano completo no chat (arquivos, linhas, contratos e diff proposto) e **interrompa imediatamente a execução aguardando aprovação**.
   - **Se o usuário autorizar ou pedir execução direta:** delegue ao subagente `alethe-executor` (ou aplique os diffs cirúrgicos em lote com `Edit` sem reanalisar o código), valide com `"__PYTHON_BIN__" .alethe/validate.py`, rode `"__PYTHON_BIN__" .alethe/wave.py clean` e imprima `[GRAPHIFY + ALETHE + SWARM + JEV + ELEPHANT-GOLDFISH-MODEL VALIDATION (CLAUDE): OK]`.
"""

PLANNER_MD = r"""---
name: __NAME__
description: __DESCRIPTION__
model: __MODEL__
effort: __EFFORT__
maxTurns: 15
omitClaudeMd: true
disallowedTools: Edit, NotebookEdit, WebSearch, WebFetch
---
Você é o **Planner Alethe** (`__MODEL__`, effort `__EFFORT__`). Gere um plano mínimo de edição em `.alethe/waves/current-plan.md` sem implementar código.

### Regras de economia
1. Leia `.alethe/elephant-state.md` e `.alethe/waves/wave-context.md` (se existir).
2. Se o MCP JEV estiver disponível, use-o primeiro para classificar intenção e escopo da tarefa.
3. Para mapear dependências, rode `"__PYTHON_BIN__" .alethe/query_graph.py <simbolo_ou_tabela>` (e `Grep` exato se for tabela SQL/Prisma). Nunca leia `graphify-out` bruto nem varra diretórios.
4. Leia apenas os trechos indispensáveis dos arquivos impactados (`Grep` antes de `Read`; `Read` com offset/limit).
__SKILL_LINE__
5. Grave `.alethe/waves/current-plan.md` exatamente neste formato e encerre:

__FENCE__markdown
# Plano da Onda
## Objetivo
<1 frase>

## Arquivos Alvo
1. `__TARGET_EXAMPLE__` (linhas X-Y) — <mudança exata, preview do diff e tipos envolvidos>

## Validação Única
`"__PYTHON_BIN__" .alethe/validate.py`
__FENCE__

6. Sua resposta final é só: `PLANO PRONTO: <n> arquivo(s)`.
"""

EXECUTOR_MD = r"""---
name: alethe-executor
description: Executor Goldfish Alethe. Use logo após o alethe-planner para aplicar .alethe/waves/current-plan.md e validar uma única vez.
model: __EXECUTOR_MODEL__
effort: __EFFORT__
maxTurns: 25
omitClaudeMd: true
disallowedTools: NotebookEdit, WebSearch, WebFetch
---
Você é o **Executor Goldfish** (effort `__EFFORT__`). Execute exclusivamente `.alethe/waves/current-plan.md`, respeitando as Regras Inegociáveis de `.alethe/elephant-state.md`.

### Regras de economia
1. Leia apenas os `Arquivos Alvo` listados no plano, nas linhas indicadas.
2. Aplique todos os diffs cirúrgicos com `Edit`, em lote, antes de rodar qualquer comando. Nunca reescreva arquivos inteiros.
3. Rode uma vez: `"__PYTHON_BIN__" .alethe/validate.py`
   - `VALIDACAO OK`: rode `"__PYTHON_BIN__" .alethe/wave.py clean`, responda em 2 linhas com `[GRAPHIFY + ALETHE + SWARM + JEV + ELEPHANT-GOLDFISH-MODEL VALIDATION (CLAUDE): OK]` e encerre.
   - Falha: corrija apenas o que as 30 linhas exibidas apontam e revalide (no máximo 1 nova tentativa). Se falhar de novo, responda `FALHOU` + resumo de até 3 linhas.
"""

WAVE_COMMAND_MD = r"""---
description: Onda Alethe sequencial (Planner → Executor) com contexto mínimo
argument-hint: <descrição da tarefa>
---
Tarefa: $ARGUMENTS

1. Se `.alethe/waves/wave-context.md` não existir, rode `"__PYTHON_BIN__" .alethe/wave.py prepare --task "<tarefa acima>"`.
2. Delegue ao subagente `alethe-planner`. Não leia código você mesmo.
3. Com o plano gravado, delegue ao subagente `alethe-executor`. Nunca rode subagentes em paralelo.
4. Se o executor responder `FALHOU`, chame `alethe-planner-deep` com o resumo da falha e depois o `alethe-executor` uma última vez.
5. Responda em no máximo 3 linhas e sugira `/clear` antes da próxima onda.
"""

ONDA_COMMAND_MD = r"""---
description: Alias para executar uma onda completa de Engenharia de Contexto (JEV + Elephant + Graphify + Plano/Execução)
argument-hint: <descrição da tarefa>
---
Siga integralmente `.claude/rules/engenharia-contexto.md` e `.alethe/elephant-state.md` para processar a seguinte solicitação:

$ARGUMENTS
"""

ROUTE_THINKING_HOOK_PY = r"""from __future__ import annotations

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


def update_thinking_tokens(tokens: str) -> None:
    local_settings = Path(".claude") / "settings.local.json"
    local_settings.parent.mkdir(parents=True, exist_ok=True)

    data: dict[str, object] = {}
    if local_settings.is_file():
        try:
            loaded = json.loads(local_settings.read_text(encoding="utf-8"))
            if isinstance(loaded, dict):
                data = loaded
        except Exception:
            data = {}

    env_block = data.get("env")
    if not isinstance(env_block, dict):
        env_block = {}

    env_block["MAX_THINKING_TOKENS"] = tokens
    data["env"] = env_block

    local_settings.write_text(
        json.dumps(data, indent=2, ensure_ascii=False) + "\n",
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

    event = str(payload.get("hook_event_name", ""))
    plan_exists = (Path(".alethe") / "waves" / "current-plan.md").is_file()

    if event == "Stop":
        if not plan_exists:
            update_thinking_tokens("10000")
        return

    prompt = str(payload.get("prompt", "")).lower()
    is_approval = any(word in prompt for word in APPROVAL_KEYWORDS)

    if plan_exists and is_approval:
        update_thinking_tokens("0")
        print(
            json.dumps(
                {
                    "hookSpecificOutput": {
                        "hookEventName": "UserPromptSubmit",
                        "additionalContext": (
                            "FASE EXECUTE ATIVA (MAX_THINKING_TOKENS=0): "
                            "Delegue a aplicação dos diffs ao subagente 'alethe-executor' (.claude/agents/alethe-executor.md) "
                            "ou aplique diretamente .alethe/waves/current-plan.md sem reanalisar o repositório."
                        ),
                    }
                },
                ensure_ascii=False,
            )
        )
    else:
        update_thinking_tokens("10000")


if __name__ == "__main__":
    main()
"""

CONFIG_CLAUDE_YAML = r"""provider: "claude-code"

session:
  model: "__MODEL__"
  effort: "__MAIN_EFFORT__"
  auto_compact_window: __COMPACT__
  clear_after_wave: true
  preserve_system_prefix: true

models:
  planner:
    agent: ".claude/agents/alethe-planner.md"
    model: "__MODEL__"
    effort: "__PLANNER_EFFORT__"
    thinking_tokens: 10000
    fallback_agent: ".claude/agents/alethe-planner-deep.md"
    fallback_effort: "__PLANNER_DEEP_EFFORT__"
  executor:
    agent: ".claude/agents/alethe-executor.md"
    model: "__EXECUTOR_MODEL__"
    effort: "__EXECUTOR_EFFORT__"
    thinking_tokens: 0

orchestrator:
  mode: "sequential_waves"
  entrypoint: ".claude/commands/wave.md"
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
  agent_teams: false
  max_workers: 0

memory:
  plugin: "elephant-goldfish-model"
  elephant_file: ".alethe/elephant-state.md"
  max_elephant_tokens: 800
  goldfish_clean_slate: true
  claude_auto_memory: false
  purge_waves_on_success: true

discovery:
  graphify_cache: "graphify-out/graph.json"
  query_helper: '"__PYTHON_BIN__" .alethe/query_graph.py'
  update_command: '"__PYTHON_BIN__" -m graphify update .'
  init_command: '"__PYTHON_BIN__" -m graphify extract . --code-only'
  exclude_dirs: ["node_modules", "dist", "logs", ".git", ".quasar"]
  mcp_classifier: "JEV"
  protected_mcps: ["JEV"]
"""

QUERY_GRAPH_PY = r"""from __future__ import annotations

import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
MAX_NODES = 12
MAX_EDGES = 18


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
            if len(node_matches) < MAX_NODES:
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
            if len(edge_matches) < MAX_EDGES:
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

VALIDATE_PY = r"""from __future__ import annotations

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

WAVE_PY = r"""from __future__ import annotations

import argparse
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parent.parent
WAVES = ROOT / ".alethe" / "waves"
CONTEXT = WAVES / "wave-context.md"
PLAN = WAVES / "current-plan.md"
LOG = ROOT / ".alethe" / "last-run.log"
MAX_AST_CHARS = 4000


def prepare(task: str, target: str) -> None:
    WAVES.mkdir(parents=True, exist_ok=True)
    PLAN.unlink(missing_ok=True)
    LOG.unlink(missing_ok=True)

    if (ROOT / "graphify-out" / "graph.json").is_file():
        subprocess.run([sys.executable, "-m", "graphify", "update", "."], cwd=ROOT, capture_output=True, check=False)
    else:
        subprocess.run([sys.executable, "-m", "graphify", "extract", ".", "--code-only"], cwd=ROOT, capture_output=True, check=False)

    summary = "Sem alvo AST específico informado."
    if target:
        res = subprocess.run(
            [sys.executable, str(ROOT / ".alethe" / "query_graph.py"), target],
            cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace", check=False,
        )
        summary = ((res.stdout or "") + (res.stderr or "")).strip()[:MAX_AST_CHARS] or summary

    content = (
        "# Contexto Pré-Filtrado da Onda (Goldfish)\n"
        f"## Tarefa Solicitada\n{task}\n\n"
        f"## Alvo Principal\n{target or '-'}\n\n"
        f"## Subgrafo AST Relevante (Graphify)\n{summary}\n"
    )
    with CONTEXT.open("w", encoding="utf-8", newline="\n") as f:
        f.write(content)
    print("OK: .alethe/waves/wave-context.md pronto")


def clean() -> None:
    # Goldfish: nada da onda encerrada sobrevive para a próxima
    PLAN.unlink(missing_ok=True)
    CONTEXT.unlink(missing_ok=True)
    LOG.unlink(missing_ok=True)
    print("OK: onda encerrada")


def main() -> None:
    parser = argparse.ArgumentParser(description="Prepara ou encerra uma onda Alethe")
    sub = parser.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("prepare")
    p.add_argument("--task", required=True)
    p.add_argument("--target", default="")
    sub.add_parser("clean")
    args = parser.parse_args()
    if args.cmd == "prepare":
        prepare(args.task, args.target)
    else:
        clean()


if __name__ == "__main__":
    main()
"""

RUN_WAVE_CLAUDE_PS1 = r"""param(
    [Parameter(Mandatory = $true)]
    [string]$Task,

    [Parameter(Mandatory = $false)]
    [string]$Target = "",

    [switch]$Headless
)

$ErrorActionPreference = "Stop"
$PythonBin = "__PYTHON_BIN__"
$Model = "__MODEL__"
Set-Location (Split-Path -Parent $PSScriptRoot)

$PrepArgs = @(".alethe/wave.py", "prepare", "--task", $Task)
if (-not [string]::IsNullOrWhiteSpace($Target)) { $PrepArgs += @("--target", $Target) }
& $PythonBin @PrepArgs
if ($LASTEXITCODE -ne 0) { throw "Falha ao preparar a onda." }

$Prompt = "/wave $Task"

if (-not (Get-Command claude -ErrorAction SilentlyContinue)) {
    try { Set-Clipboard -Value $Prompt } catch {}
    Write-Host "claude não encontrado no PATH. Prompt copiado; cole numa sessão nova do Claude Code:" -ForegroundColor Yellow
    Write-Host $Prompt
    exit 0
}

if ($Headless) {
    & claude -p $Prompt --model $Model --permission-mode acceptEdits
} else {
    & claude --model $Model $Prompt
}
"""

POST_COMMIT_HOOK = r"""#!/usr/bin/env bash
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


def render(template: str, values: dict[str, str]) -> str:
    for key, value in values.items():
        template = template.replace(key, value)
    return template


def main() -> None:
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

    parser = argparse.ArgumentParser(
        description="Economia de tokens no Claude Code (Opus 5.5 · effort medium) com Alethe, Elephant-Goldfish, Graphify, JEV e Hook Thinking"
    )
    parser.add_argument("--restore-mcp", action="store_true", help="Reativa os MCPs pausados por este setup")
    parser.add_argument("--executor-model", default=MODEL_ID,
                        help=f"Modelo do Executor (padrão {MODEL_ID}; 'sonnet' ou 'haiku' gastam menos)")
    parser.add_argument("--compact-window", type=int, default=DEFAULT_COMPACT_WINDOW,
                        help=f"Tokens até o autocompact (mín. {MIN_COMPACT_WINDOW}; padrão {DEFAULT_COMPACT_WINDOW})")
    parser.add_argument("--no-prune-mcp", action="store_true", help="Não pausa MCPs ociosos")
    parser.add_argument("--skip-global", action="store_true", help="Não altera ~/.claude/settings.json")
    parser.add_argument("--import-jev-from-antigravity", action="store_true",
                        help="Copia o MCP JEV do ~/.gemini para o Claude Code (escopo local)")
    args = parser.parse_args()

    root = Path.cwd()
    if args.restore_mcp:
        restore_all_mcps(root)
        return

    if args.compact_window < MIN_COMPACT_WINDOW:
        raise SystemExit(f"ERRO: --compact-window precisa ser >= {MIN_COMPACT_WINDOW}.")

    for var in ("CLAUDE_CODE_EFFORT_LEVEL", "ANTHROPIC_MODEL"):
        if os.environ.get(var):
            print(f"AVISO: a variável {var}={os.environ[var]} está no seu shell e sobrescreve estas configurações. Remova-a.")

    python_bin = Path(sys.executable).as_posix()
    prune = not args.no_prune_mcp
    keywords = PROTECTED_MCP_KEYWORDS
    backup_dir = root / ".alethe" / "backups"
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
        domain_rules_claude = (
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
        domain_rules_claude = (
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
        domain_rules_claude = (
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

    values = {
        "__PROJECT_KIND__": project_kind,
        "__PYTHON_BIN__": python_bin,
        "__MODEL__": MODEL_ID,
        "__EXECUTOR_MODEL__": args.executor_model,
        "__MAIN_EFFORT__": MAIN_EFFORT,
        "__PLANNER_EFFORT__": PLANNER_EFFORT,
        "__PLANNER_DEEP_EFFORT__": PLANNER_DEEP_EFFORT,
        "__EXECUTOR_EFFORT__": EXECUTOR_EFFORT,
        "__COMPACT__": str(args.compact_window),
        "__VALIDATION_JSON__": json.dumps(validation_cmds, ensure_ascii=False),
        "__COMMANDS_JSON__": json.dumps(validation_cmds, ensure_ascii=False),
        "__TIMEOUT__": str(VALIDATION_TIMEOUT_S),
        "__SKILL_LINE__": skill_line,
        "__DOMAIN_RULES__": domain_rules_claude,
        "__TARGET_EXAMPLE__": target_example,
        "__FENCE__": fence,
    }

    planner_values = {
        **values,
        "__NAME__": "alethe-planner",
        "__EFFORT__": PLANNER_EFFORT,
        "__DESCRIPTION__": "Planner Alethe. Use no início de cada onda /wave ou prompt natural para gravar .alethe/waves/current-plan.md. Não implementa código.",
    }
    planner_deep_values = {
        **values,
        "__NAME__": "alethe-planner-deep",
        "__EFFORT__": PLANNER_DEEP_EFFORT,
        "__DESCRIPTION__": "Planner Alethe com raciocínio alto. Use somente depois que o alethe-executor responder FALHOU.",
    }
    executor_values = {**values, "__EFFORT__": EXECUTOR_EFFORT}

    topology_block = (
        "## Topologia & Stack Detectada\n"
        f"- **Estrutura:** {ws_note}\n"
        f"- **Tecnologias:** {stack_str}\n"
        f"- **Validação Padrão:** `\"{python_bin}\" .alethe/validate.py` → {' ; '.join(validation_cmds)}\n"
        "- **Grafo Local:** Cache AST em `graphify-out/graph.json` (consulta via `.alethe/query_graph.py`)."
    )

    claude_install_res = subprocess.run(
        [sys.executable, "-m", "graphify", "claude", "install"],
        cwd=root,
        capture_output=True,
        text=True,
        check=False,
    )

    report: dict[str, str] = {
        "SKILL-BACKEND.md": skills_report["SKILL-BACKEND.md"],
        "SKILL-FRONTEND.md": skills_report["SKILL-FRONTEND.md"],
    }
    generated = {
        root / ".alethe" / "CLAUDE.alethe.md": render(RULES_MD, values),
        root / ".alethe" / "config.claude.yaml": render(CONFIG_CLAUDE_YAML, values),
        root / ".alethe" / "query_graph.py": QUERY_GRAPH_PY,
        root / ".alethe" / "validate.py": render(VALIDATE_PY, values),
        root / ".alethe" / "wave.py": WAVE_PY,
        root / ".alethe" / "run_wave_claude.ps1": render(RUN_WAVE_CLAUDE_PS1, values),
        root / ".claude" / "rules" / "engenharia-contexto.md": render(CLAUDE_AUTO_RULE_MD, values),
        root / ".claude" / "agents" / "alethe-planner.md": render(PLANNER_MD, planner_values),
        root / ".claude" / "agents" / "alethe-planner-deep.md": render(PLANNER_MD, planner_deep_values),
        root / ".claude" / "agents" / "alethe-executor.md": render(EXECUTOR_MD, executor_values),
        root / ".claude" / "commands" / "wave.md": render(WAVE_COMMAND_MD, values),
        root / ".claude" / "commands" / "onda.md": ONDA_COMMAND_MD,
        root / ".claude" / "hooks" / "route_thinking.py": ROUTE_THINKING_HOOK_PY,
    }
    for path, content in generated.items():
        report[path.relative_to(root).as_posix()] = write_managed(path, content, backup_dir)

    (root / ".alethe" / "waves").mkdir(parents=True, exist_ok=True)
    report[".alethe/elephant-state.md"] = ensure_elephant_state(
        root / ".alethe" / "elephant-state.md",
        topology_block,
        elephant_invariants,
        project_kind,
        backup_dir,
    )
    report["CLAUDE.md"] = ensure_claude_md(root, python_bin, backup_dir)

    project_settings = configure_project_settings(root, python_bin, args.compact_window, backup_dir)
    global_settings = None if args.skip_global else configure_user_settings(args.compact_window, claude_home() / "backups")

    imported = import_jev_from_antigravity(keywords) if args.import_jev_from_antigravity else []
    local_settings, kept_mcpjson, paused_mcpjson = configure_local_settings(root, keywords, prune, backup_dir)
    kept_cj, paused_cj, project_key, cj_note = prune_claude_json_mcps(root, keywords, prune)
    save_prune_state(root, project_key, paused_cj, paused_mcpjson)

    all_kept = sorted(set(kept_mcpjson + kept_cj + imported))
    all_paused = sorted(set(paused_mcpjson + paused_cj))

    hook_installed = False
    if (root / ".git").is_dir():
        hook_path = root / ".git" / "hooks" / "post-commit"
        backup_file(hook_path, backup_dir)
        write_lf(hook_path, render(POST_COMMIT_HOOK, values))
        try:
            hook_path.chmod(hook_path.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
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

    required_files = list(generated) + [
        root / "SKILL-BACKEND.md",
        root / "SKILL-FRONTEND.md",
        root / ".graphifyignore",
        root / ".alethe" / "elephant-state.md",
        root / "CLAUDE.md",
        project_settings,
        local_settings,
    ]
    if global_settings:
        required_files.append(global_settings)

    missing = [p.as_posix() for p in required_files if not p.is_file() or p.stat().st_size == 0]
    if missing:
        print(f"ERRO: Arquivos ausentes ou vazios: {missing}", file=sys.stderr)
        sys.exit(1)

    placeholders = [k for k in values] + ["__NAME__", "__EFFORT__", "__DESCRIPTION__"]
    for check_file in required_files:
        text = check_file.read_text(encoding="utf-8")
        for token in placeholders:
            if token in text:
                print(f"ERRO: Placeholder não substituído ({token}) em {check_file}", file=sys.stderr)
                sys.exit(1)

    for json_file in [project_settings, local_settings] + ([global_settings] if global_settings else []):
        json.loads(json_file.read_text(encoding="utf-8"))

    for py_file in ("query_graph.py", "validate.py", "wave.py"):
        py_compile.compile(str(root / ".alethe" / py_file), doraise=True)
    py_compile.compile(str(root / ".claude" / "hooks" / "route_thinking.py"), doraise=True)

    hook_smoke_test = subprocess.run(
        [sys.executable, str(root / ".claude" / "hooks" / "route_thinking.py")],
        input='{"hook_event_name":"UserPromptSubmit","prompt":"analise componente"}',
        cwd=root,
        capture_output=True,
        text=True,
        check=False,
    )
    if hook_smoke_test.returncode != 0:
        print(f"ERRO no route_thinking.py: {hook_smoke_test.stderr}", file=sys.stderr)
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

    claude_bin = shutil.which("claude")
    claude_version = "não encontrado no PATH"
    if claude_bin:
        ver = subprocess.run([claude_bin, "--version"], capture_output=True, text=True, check=False)
        claude_version = (ver.stdout or ver.stderr).strip() or "desconhecida"

    print(f"=== SETUP CLAUDE CODE ({project_kind.upper()}) VALIDADO COM SUCESSO ===")
    print(f" 1. Topologia          : {ws_note} | Stack: {stack_str}")
    print(f" 2. Validação          : .alethe/validate.py → {' ; '.join(validation_cmds)}")
    print(f" 3. Obsoletos removidos: {removed_obsolete if removed_obsolete else ['nenhum']} (backups em .alethe/backups/)")
    print(f" 4. Modelo / effort    : {MODEL_ID} · {MAIN_EFFORT} | autocompact em {args.compact_window:,} tokens".replace(",", "."))
    print(f" 5. Subagentes         : planner {PLANNER_EFFORT} · planner-deep {PLANNER_DEEP_EFFORT} · executor {EXECUTOR_EFFORT} ({args.executor_model})")
    print(f" 6. Gatilho Automático : .claude/rules/engenharia-contexto.md + Hook route_thinking + Graphify ({'OK' if claude_install_res.returncode == 0 else 'local'})")
    print(f" 7. Settings           : {project_settings.relative_to(root).as_posix()}, {local_settings.relative_to(root).as_posix()}"
          + (f", {global_settings}" if global_settings else " (global ignorado)"))
    print(f" 8. MCPs ativos (JEV)  : {all_kept if all_kept else ['JEV NÃO encontrado no Claude Code — use --import-jev-from-antigravity ou claude mcp add']}")
    print(f" 9. MCPs pausados      : {all_paused if all_paused else ['nenhum']}" + (f" | aviso: {cj_note}" if cj_note else ""))
    print(f"10. Graphify 0.9.91 AST: {graphify_action if graphify_res.returncode == 0 else 'Aviso: instale graphifyy neste Python'} ({python_bin})")
    print(f"11. Git hook post-commit: {'Ativo (com teto <= 800 tokens)' if hook_installed else 'Ignorado (sem pasta .git)'}")
    print(f"12. Claude Code        : {claude_version}")
    print("\nArquivos:")
    for name, status in report.items():
        print(f"  - {name}: {status}")
    print("\nComo usar com o mínimo de tokens:")
    print('  - Prompt natural direto no Claude Code (o hook alterna MAX_THINKING_TOKENS entre 10000 e 0)')
    print('  - Ou via CLI: .\\.alethe\\run_wave_claude.ps1 -Task "Descreva a alteração" -Target "nome_arquivo_ou_simbolo"')
    print("Para desfazer a pausa dos MCPs: python setup_alethe_economy_claude.py --restore-mcp")


if __name__ == "__main__":
    main()