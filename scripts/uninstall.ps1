# Removes everything install.ps1 added: L-Connect's ga2v goes back to its original state.
param([string]$Ga2v = 'C:\Program Files\Lian-Li\L-Connect 3\Assets\ga2v')

$ErrorActionPreference = 'Stop'

if (-not ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    Start-Process (Get-Process -Id $PID).Path -Verb RunAs -ArgumentList "-NoExit -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Ga2v `"$Ga2v`""
    return
}

. (Join-Path $PSScriptRoot 'common.ps1')

Stop-LConnect

$idxPath = Join-Path $Ga2v 'index.html'
$idx = [IO.File]::ReadAllText($idxPath, [Text.Encoding]::UTF8)
[IO.File]::WriteAllText($idxPath, (Remove-HSTags $idx), (New-Object Text.UTF8Encoding($false)))
$custom = Join-Path $Ga2v 'custom'
if (Test-Path $custom) { Remove-Item $custom -Recurse -Force }

Start-LConnectService
Write-Host "Custom themes removed, L-Connect is back to its original Style Express." -ForegroundColor Green
Write-Host "Your themes are kept in $(Join-Path $env:ProgramData 'HydroShift LCD Theme Editor\themes') (delete that folder by hand if you no longer want them)."
