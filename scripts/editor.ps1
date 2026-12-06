# Starts the theme editor (local server on 127.0.0.1) and opens it in the default browser.
# Close this window (or Ctrl+C) to stop the server.
param([int]$Port = 8765)

$repo = Split-Path $PSScriptRoot -Parent
$py = (Get-Command python -ErrorAction SilentlyContinue) ?? (Get-Command py -ErrorAction SilentlyContinue)
if (-not $py) { throw "Python 3 is required (https://www.python.org/downloads/)" }

Start-Job { Start-Sleep 1; Start-Process "http://127.0.0.1:$using:Port/" } | Out-Null
& $py.Source -I (Join-Path $repo 'tools\devserver.py') --port $Port
