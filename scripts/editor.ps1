# Starts the theme editor (local server on 127.0.0.1) and opens it in the default browser.
# Close this window (or Ctrl+C) to stop the server.
# Works with Windows PowerShell 5.1 and PowerShell 7.
param([int]$Port = 8765)

$repo = Split-Path $PSScriptRoot -Parent
$py = Get-Command python -ErrorAction SilentlyContinue
if (-not $py) { $py = Get-Command py -ErrorAction SilentlyContinue }
if (-not $py) { throw "Python 3 is required (https://www.python.org/downloads/)" }

Start-Job -ArgumentList $Port { param($p) Start-Sleep 1; Start-Process "http://127.0.0.1:$p/" } | Out-Null
# Exit code 3 = the editor asked for a restart (after an update): start the server again with the new code
$env:HS_EDITOR_LOOP = '1'
do {
    & $py.Source -I (Join-Path $repo 'tools\devserver.py') --port $Port
} while ($LASTEXITCODE -eq 3)
