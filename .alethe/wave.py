from __future__ import annotations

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
