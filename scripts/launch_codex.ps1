# Windows PowerShell: Codex CLI を1セッション起動し、記録をローカルに保存します。
# 例: .\scripts\launch_codex.ps1 -Mode start
#     .\scripts\launch_codex.ps1 -Mode continue
param(
    [ValidateSet("start", "continue")]
    [string]$Mode = "start"
)
$ErrorActionPreference = "Stop"
$root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$promptFile = if ($Mode -eq "start") { "prompts/START_AUTONOMOUS.md" } else { "prompts/CONTINUE.md" }
$codex = Get-Command codex -ErrorAction SilentlyContinue
if (-not $codex) {
    throw "Codex CLI が見つかりません。codex --help を実行できる環境を用意してください。"
}
$prompt = Get-Content -Raw -Encoding UTF8 (Join-Path $root $promptFile)
$logs = Join-Path $root "logs"
New-Item -ItemType Directory -Path $logs -Force | Out-Null
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$logFile = Join-Path $logs "codex-$Mode-$stamp.log"
Push-Location $root
try {
    Write-Host "Project: $root"
    Write-Host "Prompt: $promptFile"
    Write-Host "Log: $logFile"
    Write-Host "必要な操作権限とネットワークアクセスは、最小限に設定してください。"
    & codex exec --full-auto $prompt 2>&1 | Tee-Object -FilePath $logFile
    $exit = $LASTEXITCODE
    Write-Host "Codex終了コード: $exit"
    if ($exit -ne 0) { Write-Warning "失敗または中断です。ログと docs/07_handoff.md を確認してください。" }
} finally {
    Pop-Location
}
