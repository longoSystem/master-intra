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
