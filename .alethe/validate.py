from __future__ import annotations

from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parent.parent
LOG = ROOT / ".alethe" / "last-run.log"
COMMANDS: list[str] = ["npm run typecheck"]
TIMEOUT_S = 900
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
