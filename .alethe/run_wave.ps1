param(
    [Parameter(Mandatory = $false)]
    [string]$Task = "",

    [Parameter(Mandatory = $false)]
    [string]$Target = "",

    [Parameter(Mandatory = $false)]
    [ValidateSet("plan", "execute")]
    [string]$Phase = "plan"
)

$ErrorActionPreference = "Stop"
$PythonBin = "C:/Users/longo.juliano/AppData/Local/Python/pythoncore-3.14-64/python.exe"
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
