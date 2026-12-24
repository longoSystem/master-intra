#!/usr/bin/env python3
"""Módulo compartilhado de orquestração das waves do `master-intra` — Fase 1 (MVP: base e comunicação oficial).

Provê:
- Validação estrita do diretório raiz (`master-intra`);
- Leitura e escrita atômica/deduplicada de `.etapas_concluidas`;
- Controle de etapas com falha em `.etapas_falhadas` para suporte a `--retry-failed`;
- Logging unificado append-only em `controle_execucao.log` (UTF-8);
- Lock exclusivo `.automacao.lock` impedindo execução simultânea;
- Execução sem timeout (aguarda conclusão da CLI/gate), política de retry, detecção de cota/rate-limit e gates de validação.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import signal
import socket
import subprocess
import sys
import tempfile
import time
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Callable, Iterable, Sequence

EXPECTED_REPO_NAME = "master-intra"
WAVE_LABEL = "Fase 1 (MVP: base e comunicação oficial)"
# Subpastas que precisam existir antes desta automação (a Fase 1 cria api/web/contratos na etapa 01).
REQUIRED_SUBDIRS: tuple[str, ...] = ("planejamento",)
DEFAULT_RETRIES = 1
DEFAULT_RETRY_DELAY_SECONDS = 10
DEFAULT_ERROR_TAIL_LINES = 25

# Padrões que indicam exaustão de cota/rate-limit (interrompem imediatamente para permitir troca de CLI).
QUOTA_RATE_LIMIT_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"\brate[_\s-]?limit\b", re.IGNORECASE),
    re.compile(r"\btoo many requests\b", re.IGNORECASE),
    re.compile(r"\b429\b", re.IGNORECASE),
    re.compile(r"\bquota\b", re.IGNORECASE),
    re.compile(r"\binsufficient_quota\b", re.IGNORECASE),
    re.compile(r"\bresource[_\s-]?exhausted\b", re.IGNORECASE),
    re.compile(r"\bcredit balance\b", re.IGNORECASE),
    re.compile(r"\busage limit\b", re.IGNORECASE),
    re.compile(r"\blimit reached\b", re.IGNORECASE),
    re.compile(r"\boverloaded_error\b", re.IGNORECASE),
)

# Gates objetivos de validação executados após o retorno exit 0 da CLI.
# Cada item é uma lista de comandos (lista de args), executados em ordem a partir da raiz.
VALIDATION_GATES: dict[str, list[list[str]]] = {
    "01_setup_raiz_contratos_e_infra": [
        ["npm", "run", "build", "--prefix", "packages/contratos"],
        ["npm", "run", "build", "--prefix", "master-intra-api"],
        ["npm", "run", "typecheck", "--prefix", "master-intra-web"],
        ["npm", "run", "build", "--prefix", "master-intra-web"],
    ],
    "02_banco_schema_fase1_rls_e_seeds": [
        ["npx", "--prefix", "master-intra-api", "prisma", "validate"],
        ["npm", "run", "build", "--prefix", "master-intra-api"],
    ],
    "03_backend_estrutura_usuarios_acessos_e_auth": [
        ["npm", "run", "build", "--prefix", "packages/contratos"],
        ["npm", "run", "build", "--prefix", "master-intra-api"],
        ["npm", "test", "--prefix", "master-intra-api"],
    ],
    "04_backend_servicos_comuns_notificacoes_e_lgpd": [
        ["npm", "run", "build", "--prefix", "packages/contratos"],
        ["npm", "run", "build", "--prefix", "master-intra-api"],
        ["npm", "test", "--prefix", "master-intra-api"],
    ],
    "05_backend_comunicacao_oficial": [
        ["npm", "run", "build", "--prefix", "packages/contratos"],
        ["npm", "run", "build", "--prefix", "master-intra-api"],
        ["npm", "test", "--prefix", "master-intra-api"],
    ],
    "06_backend_perfil_inicio_social_e_aniversariantes": [
        ["npm", "run", "build", "--prefix", "packages/contratos"],
        ["npm", "run", "build", "--prefix", "master-intra-api"],
        ["npm", "test", "--prefix", "master-intra-api"],
    ],
    "07_backend_enquetes_contatos_e_softwares": [
        ["npm", "run", "build", "--prefix", "packages/contratos"],
        ["npm", "run", "build", "--prefix", "master-intra-api"],
        ["npm", "test", "--prefix", "master-intra-api"],
    ],
    "08_frontend_setup_ds_auth_layout_e_inicio": [
        ["npm", "run", "build", "--prefix", "packages/contratos"],
        ["npm", "run", "typecheck", "--prefix", "master-intra-web"],
        ["npm", "run", "build", "--prefix", "master-intra-web"],
    ],
    "09_frontend_perfil_lgpd_e_administracao": [
        ["npm", "run", "build", "--prefix", "packages/contratos"],
        ["npm", "run", "typecheck", "--prefix", "master-intra-web"],
        ["npm", "run", "build", "--prefix", "master-intra-web"],
    ],
    "10_frontend_comunicacao_oficial": [
        ["npm", "run", "build", "--prefix", "packages/contratos"],
        ["npm", "run", "typecheck", "--prefix", "master-intra-web"],
        ["npm", "run", "build", "--prefix", "master-intra-web"],
    ],
    "11_frontend_social_enquetes_contatos_e_softwares": [
        ["npm", "run", "build", "--prefix", "packages/contratos"],
        ["npm", "run", "typecheck", "--prefix", "master-intra-web"],
        ["npm", "run", "build", "--prefix", "master-intra-web"],
    ],
    "12_integracao_testes_seguranca_e_auditoria": [
        ["npm", "run", "build", "--prefix", "packages/contratos"],
        ["npx", "--prefix", "master-intra-api", "prisma", "validate"],
        ["npm", "run", "build", "--prefix", "master-intra-api"],
        ["npm", "test", "--prefix", "master-intra-api"],
        ["npm", "run", "typecheck", "--prefix", "master-intra-web"],
        ["npm", "run", "build", "--prefix", "master-intra-web"],
        ["npm", "test", "--prefix", "master-intra-web"],
    ],
}


@dataclass(frozen=True)
class RunnerConfig:
    """Configuração específica de cada CLI executora."""

    script_name: str
    cli_name: str
    default_model: str
    default_effort: str
    build_command: Callable[[str, str, str, str, str], tuple[list[str], str | None]]


@dataclass(frozen=True)
class WavePaths:
    """Caminhos canônicos resolvidos a partir do diretório da automação."""

    script_dir: Path
    repo_root: Path
    prompts_dir: Path
    checkpoint_file: Path
    failed_file: Path
    log_file: Path
    lock_file: Path


@dataclass(frozen=True)
class StepItem:
    """Representa um prompt de etapa ordenado."""

    step_id: str
    prompt_path: Path


def timestamp_now() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def resolve_paths(script_file: str) -> WavePaths:
    script_dir = Path(script_file).resolve().parent
    repo_root = script_dir.parent.parent.resolve()
    return WavePaths(
        script_dir=script_dir,
        repo_root=repo_root,
        prompts_dir=script_dir / "prompts",
        checkpoint_file=script_dir / ".etapas_concluidas",
        failed_file=script_dir / ".etapas_falhadas",
        log_file=script_dir / "controle_execucao.log",
        lock_file=script_dir / ".automacao.lock",
    )


def validate_repo_root(paths: WavePaths) -> None:
    """Garante que o script foi invocado exatamente a partir da raiz `master-intra`."""
    cwd = Path.cwd().resolve()
    if paths.repo_root.name != EXPECTED_REPO_NAME:
        raise SystemExit(
            f"ERRO: Estrutura inesperada. Esperava pasta raiz '{EXPECTED_REPO_NAME}', "
            f"mas encontrou '{paths.repo_root}'."
        )
    if cwd != paths.repo_root:
        raise SystemExit(
            f"ERRO: Este script deve ser executado a partir da raiz '{EXPECTED_REPO_NAME}'.\n"
            f"  Diretório atual: {cwd}\n"
            f"  Raiz esperada:   {paths.repo_root}\n"
            f"Dica: execute `cd \"{paths.repo_root}\"` e rode o script novamente."
        )
    missing = [
        rel
        for rel in REQUIRED_SUBDIRS
        if not (paths.repo_root / rel).is_dir()
    ]
    if missing:
        raise SystemExit(
            f"ERRO: Subpastas obrigatórias ausentes na raiz '{paths.repo_root}': "
            f"{', '.join(missing)}."
        )
    if not paths.prompts_dir.is_dir():
        raise SystemExit(
            f"ERRO: Diretório de prompts não encontrado: '{paths.prompts_dir}'."
        )


def discover_steps(prompts_dir: Path) -> list[StepItem]:
    prompt_files = sorted(prompts_dir.glob("*.txt"), key=lambda p: p.name)
    return [StepItem(step_id=p.stem, prompt_path=p) for p in prompt_files]


def _read_id_list(file_path: Path) -> list[str]:
    if not file_path.exists():
        return []
    seen: set[str] = set()
    items: list[str] = []
    for raw_line in file_path.read_text(encoding="utf-8-sig").splitlines():
        line = raw_line.strip()
        if line and line not in seen:
            seen.add(line)
            items.append(line)
    return items


def _write_id_list_atomic(file_path: Path, items: Iterable[str]) -> None:
    deduped: list[str] = []
    seen: set[str] = set()
    for item in items:
        clean = item.strip()
        if clean and clean not in seen:
            seen.add(clean)
            deduped.append(clean)

    content = ("\n".join(deduped) + "\n") if deduped else ""
    file_path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(
        prefix=f".{file_path.name}.",
        suffix=".tmp",
        dir=str(file_path.parent),
    )
    tmp_path = Path(tmp_name)
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(tmp_path, file_path)
    finally:
        if tmp_path.exists():
            tmp_path.unlink(missing_ok=True)


def load_completed(paths: WavePaths) -> list[str]:
    return _read_id_list(paths.checkpoint_file)


def mark_completed(paths: WavePaths, step_id: str) -> None:
    completed = load_completed(paths)
    if step_id not in completed:
        completed.append(step_id)
    _write_id_list_atomic(paths.checkpoint_file, completed)
    # Remove da lista de falhadas caso tenha sido reexecutada com sucesso.
    failed = [s for s in load_failed(paths) if s != step_id]
    _write_id_list_atomic(paths.failed_file, failed)


def load_failed(paths: WavePaths) -> list[str]:
    return _read_id_list(paths.failed_file)


def mark_failed(paths: WavePaths, step_id: str) -> None:
    failed = load_failed(paths)
    if step_id not in failed:
        failed.append(step_id)
    _write_id_list_atomic(paths.failed_file, failed)


def append_log(paths: WavePaths, text: str) -> None:
    paths.log_file.parent.mkdir(parents=True, exist_ok=True)
    with paths.log_file.open("a", encoding="utf-8", newline="\n") as handle:
        handle.write(text)
        if not text.endswith("\n"):
            handle.write("\n")


def log_event(
    paths: WavePaths,
    *,
    script_name: str,
    cli_name: str,
    model: str,
    effort: str,
    step_id: str,
    status: str,
    duration_s: float | None = None,
    exit_code: int | None = None,
    summary: str | None = None,
) -> None:
    parts = [
        f"[{timestamp_now()}]",
        f"ETAPA: {step_id}",
        f"SCRIPT: {script_name}",
        f"CLI: {cli_name}",
        f"MODEL: {model}",
        f"EFFORT: {effort}",
        f"STATUS: {status}",
    ]
    if duration_s is not None:
        parts.append(f"DURACAO: {duration_s:.1f}s")
    if exit_code is not None:
        parts.append(f"EXIT: {exit_code}")
    if summary:
        compact = " ".join(summary.splitlines()).strip()
        parts.append(f"RESUMO: {compact[:500]}")
    line = " === " + " | ".join(parts) + " ==="
    append_log(paths, line)
    print(line, flush=True)


def detect_quota_or_rate_limit(output: str) -> bool:
    return any(pattern.search(output) for pattern in QUOTA_RATE_LIMIT_PATTERNS)


def summarize_error(output: str, max_lines: int = DEFAULT_ERROR_TAIL_LINES) -> str:
    lines = [ln.strip() for ln in output.splitlines() if ln.strip()]
    if not lines:
        return "Sem saída capturada."
    return " | ".join(lines[-max_lines:])[:500]


class ExecutionLock:
    """Lock exclusivo em arquivo para impedir execuções paralelas sobre o mesmo repo."""

    def __init__(self, paths: WavePaths, script_name: str, cli_name: str, model: str, force: bool = False) -> None:
        self.lock_file = paths.lock_file
        self.script_name = script_name
        self.cli_name = cli_name
        self.model = model
        self.force = force
        self._acquired = False

    def acquire(self) -> None:
        if self.lock_file.exists() and not self.force:
            holder = self.lock_file.read_text(encoding="utf-8", errors="replace").strip()
            raise SystemExit(
                f"ERRO: Execução bloqueada por lock ativo '{self.lock_file}'.\n"
                f"  Detalhes do detentor: {holder}\n"
                f"Aguarde o término do outro processo ou use --force-lock caso o processo anterior tenha sido encerrado."
            )
        if self.lock_file.exists() and self.force:
            self.lock_file.unlink(missing_ok=True)

        payload = {
            "pid": os.getpid(),
            "host": socket.gethostname(),
            "script": self.script_name,
            "cli": self.cli_name,
            "model": self.model,
            "started_at": timestamp_now(),
        }
        try:
            fd = os.open(str(self.lock_file), os.O_CREAT | os.O_EXCL | os.O_WRONLY)
        except FileExistsError as exc:
            raise SystemExit(
                f"ERRO: Lock '{self.lock_file}' acabou de ser criado por outro processo."
            ) from exc
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
            json.dump(payload, handle, ensure_ascii=False, indent=2)
            handle.write("\n")
        self._acquired = True

    def release(self) -> None:
        if self._acquired and self.lock_file.exists():
            self.lock_file.unlink(missing_ok=True)
            self._acquired = False

    def __enter__(self) -> "ExecutionLock":
        self.acquire()
        return self

    def __exit__(self, *_: object) -> None:
        self.release()


def select_steps(
    all_steps: Sequence[StepItem],
    completed: set[str],
    failed: set[str],
    *,
    only: str | None,
    start_from: str | None,
    retry_failed: bool,
) -> list[StepItem]:
    if not all_steps:
        return []

    by_id = {s.step_id: s for s in all_steps}
    if only:
        if only not in by_id:
            available = ", ".join(s.step_id for s in all_steps)
            raise SystemExit(f"ERRO: Etapa '{only}' não encontrada.\nEtapas disponíveis: {available}")
        return [by_id[only]]

    if start_from:
        ids = [s.step_id for s in all_steps]
        if start_from not in ids:
            available = ", ".join(ids)
            raise SystemExit(f"ERRO: Etapa '{start_from}' não encontrada.\nEtapas disponíveis: {available}")
        start_idx = ids.index(start_from)
        candidates = list(all_steps[start_idx:])
    else:
        candidates = list(all_steps)

    if retry_failed:
        return [s for s in candidates if s.step_id in failed and s.step_id not in completed]

    return [s for s in candidates if s.step_id not in completed]


def resolve_executable(executable: str) -> str:
    resolved = shutil.which(executable)
    if not resolved:
        raise FileNotFoundError(
            f"Utilitário '{executable}' não encontrado no PATH do sistema."
        )
    return resolved


def run_validation_gate(
    paths: WavePaths,
    step_id: str,
) -> tuple[bool, str]:
    commands = VALIDATION_GATES.get(step_id, [])
    if not commands:
        return True, "Sem gate automático definido para esta etapa."

    combined_output: list[str] = []
    for raw_cmd in commands:
        exe = resolve_executable(raw_cmd[0])
        cmd = [exe, *raw_cmd[1:]]
        display = " ".join(raw_cmd)
        append_log(paths, f"[{timestamp_now()}] [GATE] Executando: {display}")
        print(f"  [GATE] {display}", flush=True)
        proc = subprocess.run(
            cmd,
            cwd=str(paths.repo_root),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            check=False,
        )

        out = (proc.stdout or "") + (("\n" + proc.stderr) if proc.stderr else "")
        if out.strip():
            append_log(paths, out)
            combined_output.append(out)
        if proc.returncode != 0:
            msg = f"Gate falhou (exit {proc.returncode}): {display} | {summarize_error(out, 12)}"
            append_log(paths, f"[{timestamp_now()}] [GATE-FAIL] {msg}")
            return False, msg

    return True, "Todos os gates da etapa passaram."


def build_arg_parser(config: RunnerConfig) -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            f"Orquestrador de waves do master-intra ({WAVE_LABEL}) usando CLI `{config.cli_name}` "
            f"(modelo padrão: {config.default_model}, esforço: {config.default_effort})."
        )
    )
    parser.add_argument("--dry-run", action="store_true", help="Lista etapas pendentes e gates sem executar a CLI.")
    parser.add_argument("--only", metavar="ETAPA", help="Executa apenas a etapa informada (ex.: 01_setup_raiz_contratos_e_infra).")
    parser.add_argument("--from", dest="start_from", metavar="ETAPA", help="Inicia a partir da etapa informada (inclusive).")
    parser.add_argument("--retry-failed", action="store_true", help="Reexecuta apenas etapas registradas em .etapas_falhadas.")
    parser.add_argument("--model", default=config.default_model, help=f"Modelo alvo (padrão: {config.default_model}).")
    parser.add_argument("--effort", default=config.default_effort, help=f"Nível de esforço/raciocínio (padrão: {config.default_effort}).")
    parser.add_argument("--retries", type=int, default=DEFAULT_RETRIES, help=f"Número máximo de tentativas por etapa (padrão: {DEFAULT_RETRIES}).")
    parser.add_argument("--retry-delay", type=int, default=DEFAULT_RETRY_DELAY_SECONDS, help=f"Intervalo entre tentativas em segundos (padrão: {DEFAULT_RETRY_DELAY_SECONDS}).")
    parser.add_argument("--skip-validation", action="store_true", help="Pula gates automáticos pós-etapa (não recomendado).")
    parser.add_argument("--force-lock", action="store_true", help="Remove um .automacao.lock órfão antes de iniciar.")
    parser.add_argument(
        "--prompt-mode",
        choices=("stdin", "arg"),
        default="stdin",
        help="Como entregar o prompt à CLI: stdin (padrão, evita limite de 32KB no Windows) ou arg.",
    )
    return parser


def run_orchestrator(config: RunnerConfig, script_file: str, argv: Sequence[str] | None = None) -> int:
    parser = build_arg_parser(config)
    args = parser.parse_args(argv)

    paths = resolve_paths(script_file)
    validate_repo_root(paths)

    if args.only and args.start_from:
        raise SystemExit("ERRO: Não combine --only com --from.")
    if args.retries < 1:
        raise SystemExit("ERRO: --retries deve ser >= 1.")

    all_steps = discover_steps(paths.prompts_dir)
    if not all_steps:
        raise SystemExit(f"ERRO: Nenhum arquivo .txt encontrado em '{paths.prompts_dir}'.")

    completed_list = load_completed(paths)
    failed_list = load_failed(paths)
    selected = select_steps(
        all_steps,
        set(completed_list),
        set(failed_list),
        only=args.only,
        start_from=args.start_from,
        retry_failed=args.retry_failed,
    )

    cli_path = shutil.which(config.cli_name)

    if args.dry_run:
        print("==========================================================")
        print(f"  DRY-RUN — {config.script_name} ({config.cli_name})")
        print(f"  Raiz:      {paths.repo_root}")
        print(f"  Modelo:    {args.model} | Effort: {args.effort}")
        print(f"  CLI PATH:  {cli_path or 'NAO ENCONTRADO NO PATH'}")
        print(f"  Prompts:   {len(all_steps)} | Concluídas: {len(completed_list)} | Falhadas: {len(failed_list)}")
        print(f"  Lock:      {'ATIVO' if paths.lock_file.exists() else 'livre'}")
        print(f"  Checkpoint:{' '}{paths.checkpoint_file.relative_to(paths.repo_root)}")
        print(f"  Log:       {' '}{paths.log_file.relative_to(paths.repo_root)}")
        print("==========================================================")
        if not selected:
            print("Nenhuma etapa pendente para os filtros informados.")
            return 0
        for idx, step in enumerate(selected, start=1):
            gates = VALIDATION_GATES.get(step.step_id, [])
            gate_desc = f"{len(gates)} gate(s)" if gates else "sem gate"
            print(f"  {idx:02d}. [PENDENTE] {step.step_id} ({step.prompt_path.name} | {gate_desc})")
        return 0

    if not cli_path:
        raise SystemExit(
            f"ERRO: A CLI '{config.cli_name}' não está instalada ou não está no PATH."
        )

    lock = ExecutionLock(paths, config.script_name, config.cli_name, args.model, force=args.force_lock)

    def _handle_signal(signum: int, _frame: object) -> None:
        lock.release()
        raise SystemExit(128 + signum)

    previous_sigint = signal.signal(signal.SIGINT, _handle_signal)
    previous_sigterm = signal.signal(signal.SIGTERM, _handle_signal)

    try:
        with lock:
            print("==========================================================")
            print(f"  Iniciando {config.script_name} — master-intra ({WAVE_LABEL})")
            print(f"  CLI: {cli_path} | Modelo: {args.model} | Effort: {args.effort}")
            print(f"  Etapas selecionadas: {len(selected)} de {len(all_steps)}")
            print("==========================================================")

            if not selected:
                print("Nenhuma etapa pendente. Execução finalizada sem alterações.")
                return 0

            for step in selected:
                prompt_text = step.prompt_path.read_text(encoding="utf-8")
                step_succeeded = False

                for attempt in range(1, args.retries + 1):
                    t0 = time.monotonic()
                    log_event(
                        paths,
                        script_name=config.script_name,
                        cli_name=config.cli_name,
                        model=args.model,
                        effort=args.effort,
                        step_id=step.step_id,
                        status=f"INICIO (tentativa {attempt}/{args.retries})",
                    )

                    cmd, stdin_payload = config.build_command(
                        cli_path,
                        args.model,
                        args.effort,
                        prompt_text,
                        args.prompt_mode,
                    )

                    proc = subprocess.run(
                        cmd,
                        cwd=str(paths.repo_root),
                        input=stdin_payload,
                        capture_output=True,
                        text=True,
                        encoding="utf-8",
                        errors="replace",
                        check=False,
                    )

                    duration_s = time.monotonic() - t0
                    combined = (proc.stdout or "") + (("\n" + proc.stderr) if proc.stderr else "")
                    if combined.strip():
                        append_log(paths, combined)

                    if proc.returncode != 0:
                        is_quota = detect_quota_or_rate_limit(combined)
                        status = "QUOTA_OR_RATE_LIMIT" if is_quota else "ERRO_CLI"
                        mark_failed(paths, step.step_id)
                        log_event(
                            paths,
                            script_name=config.script_name,
                            cli_name=config.cli_name,
                            model=args.model,
                            effort=args.effort,
                            step_id=step.step_id,
                            status=status,
                            duration_s=duration_s,
                            exit_code=proc.returncode,
                            summary=summarize_error(combined),
                        )
                        if is_quota:
                            print(
                                f"\n[AVISO] Cota/rate-limit detectado na etapa '{step.step_id}'. "
                                f"Execução encerrada com segurança para permitir continuação pelo outro script."
                            )
                            return 2
                        if attempt < args.retries:
                            time.sleep(args.retry_delay)
                            continue
                        return 1

                    # CLI terminou com 0; validar gate objetivo antes de marcar como concluída.
                    if not args.skip_validation:
                        gate_ok, gate_msg = run_validation_gate(paths, step.step_id)
                        if not gate_ok:
                            mark_failed(paths, step.step_id)
                            log_event(
                                paths,
                                script_name=config.script_name,
                                cli_name=config.cli_name,
                                model=args.model,
                                effort=args.effort,
                                step_id=step.step_id,
                                status="ERRO_GATE",
                                duration_s=time.monotonic() - t0,
                                exit_code=0,
                                summary=gate_msg,
                            )
                            if attempt < args.retries:
                                time.sleep(args.retry_delay)
                                continue
                            return 1

                    mark_completed(paths, step.step_id)
                    log_event(
                        paths,
                        script_name=config.script_name,
                        cli_name=config.cli_name,
                        model=args.model,
                        effort=args.effort,
                        step_id=step.step_id,
                        status="OK",
                        duration_s=time.monotonic() - t0,
                        exit_code=0,
                    )
                    step_succeeded = True
                    break

                if not step_succeeded:
                    return 1

            print("==========================================================")
            print("  Todas as etapas selecionadas foram concluídas com sucesso.")
            print("==========================================================")
            return 0
    finally:
        signal.signal(signal.SIGINT, previous_sigint)
        signal.signal(signal.SIGTERM, previous_sigterm)
