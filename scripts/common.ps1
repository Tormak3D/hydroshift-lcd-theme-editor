# Shared helpers for install.ps1 / uninstall.ps1 (dot-sourced)

$HSTags = '<script src="custom/hs-engine.js"></script><script src="custom/themes.js"></script><script src="custom/hs-loader.js"></script>'

# Removes every script tag we may have added, including the first prototype (custom/loader.js)
function Remove-HSTags([string]$html) {
    return [regex]::Replace($html, '<script src="custom/(hs-engine|themes|hs-loader|loader)\.js"></script>', '')
}

function Stop-LConnect {
    Get-Process 'L-Connect 3' -ErrorAction SilentlyContinue | Stop-Process -Force
    Stop-Service LConnectServiceWatcher -ErrorAction SilentlyContinue
    Stop-Service LConnectService -Force
}

function Start-LConnectService {
    Start-Service LConnectService
    Start-Service LConnectServiceWatcher -ErrorAction SilentlyContinue
}
