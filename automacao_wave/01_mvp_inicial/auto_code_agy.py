#!/usr/bin/env python3
"""Orquestrador Python para execução das waves do `master-intra` — Fase 1 (MVP: base e comunicação oficial) via Antigravity CLI (`agy`).

Modelo e esforço verificados localmente via `agy models` e `agy --help` (v1.6.1):
- CLI: `agy`
- Modelo padrão: `gemini-4-hydrogen-medium` (`Gemini Hydrogen (Medium)`)
- Effort padrão: `medium` (`--effort medium`)
- Modo headless: `--dangerously-skip-permissions --output-format text` (sem limite de timeout)
"""

from __future__ import annotations

import sys

from automacao_common import RunnerConfig, run_orchestrator


def build_agy_command(
    cli_path: str,
    model: str,
    effort: str,
    prompt_text: str,
    prompt_mode: str,
) -> tuple[list[str], str | None]:
    cmd = [
        cli_path,
        "--model",
        model,
        "--effort",
        effort,
        "--dangerously-skip-permissions",
        "--output-format",
        "text",
    ]
    if prompt_mode == "arg":
        cmd.extend(["--print", prompt_text])
        return cmd, None
    return cmd, prompt_text


CONFIG = RunnerConfig(
    script_name="auto_code_agy.py",
    cli_name="agy",
    default_model="gemini-4-hydrogen-medium",
    default_effort="medium",
    build_command=build_agy_command,
)


def main() -> int:
    return run_orchestrator(CONFIG, __file__, sys.argv[1:])


if __name__ == "__main__":
    raise SystemExit(main())
