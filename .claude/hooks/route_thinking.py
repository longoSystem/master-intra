from __future__ import annotations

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
