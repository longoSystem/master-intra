#!/usr/bin/env python3
"""Orquestrador Python para execução das waves do `master-intra` — Fase 1 (MVP: base e comunicação oficial) via Claude Code (`claude`).

Modelo e esforço verificados localmente em `~/.claude/settings.json` e `claude --help` (v2.1.351):
- CLI: `claude`
- Modelo padrão: `claude-opus-5-6`
- Effort padrão: `medium` (`--effort medium`)
- Modo headless: `-p --dangerously-skip-permissions --output-format text`
"""

from __future__ import annotations

import sys

from automacao_common import RunnerConfig, run_orchestrator


def build_claude_command(
    cli_path: str,
    model: str,
    effort: str,
    prompt_text: str,
    prompt_mode: str,
) -> tuple[list[str], str | None]:
    cmd = [
        cli_path,
        "--print",
        "--model",
        model,
        "--effort",
        effort,
        "--dangerously-skip-permissions",
        "--output-format",
        "text",
    ]
    if prompt_mode == "arg":
        cmd.append(prompt_text)
        return cmd, None
    return cmd, prompt_text


CONFIG = RunnerConfig(
    script_name="auto_code_claude.py",
    cli_name="claude",
    default_model="claude-opus-5-6",
    default_effort="medium",
    build_command=build_claude_command,
)


def main() -> int:
    return run_orchestrator(CONFIG, __file__, sys.argv[1:])


if __name__ == "__main__":
    raise SystemExit(main())
