param(
    [Parameter(Mandatory = $true)]
    [string]$Task,

    [Parameter(Mandatory = $false)]
    [string]$Target = "",

    [switch]$Headless
)

$ErrorActionPreference = "Stop"
$PythonBin = "C:/Users/longo.juliano/AppData/Local/Python/pythoncore-3.14-64/python.exe"
$Model = "claude-opus-5-5"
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
