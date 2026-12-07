# Installs the runtime and every theme of the theme library into L-Connect 3 (HydroShift LCD, 1st gen).
#
#   - theme library shared by all users: %ProgramData%\HydroShift LCD Theme Editor\themes
#     (created if needed; the themes of the repository's old themes\ folder are copied there once)
#   - copies runtime\hs-engine.js and runtime\hs-loader.js to Assets\ga2v\custom\
#   - copies each theme (theme.json + assets) to Assets\ga2v\custom\themes-<stamp>\<id>\
#   - generates Assets\ga2v\custom\themes.js (window.HS_THEMES = [...])
#   - adds the three <script> tags to Assets\ga2v\index.html (idempotent)
#   - gives the local Users group write access to the library and to Assets\ga2v\custom\
#     (later updates: the editor's "Publish" button or tools\publish.py, from any Windows
#     account, no admin rights, no service restart)
#   - restarts the L-Connect service
#
# Then pick, in L-Connect 3 > HydroShift LCD > Style Express, the slot named in theme.json ("slot").
# Run it again after each L-Connect update (updates overwrite ga2v).

# -NoService: no elevation, no service stop/start (to test against a copy of ga2v)
# -Themes: theme library (default: %ProgramData%\HydroShift LCD Theme Editor\themes)
# -GrantTo: account or group given write access to the library and ga2v\custom (default: local Users group)
# -Python: python.exe used to generate custom\ (default: found on PATH; fallback: PowerShell generator)
param([string]$Ga2v = 'C:\Program Files\Lian-Li\L-Connect 3\Assets\ga2v', [switch]$NoService,
      [string]$Themes = '', [string]$GrantTo = '*S-1-5-32-545', [string]$Python = '')

if (-not $Themes) { $Themes = Join-Path $env:ProgramData 'HydroShift LCD Theme Editor\themes' }

$ErrorActionPreference = 'Stop'

if (-not $NoService -and -not ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    $argList = "-NoExit -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Ga2v `"$Ga2v`" -Themes `"$Themes`" -GrantTo `"$GrantTo`""
    if ($Python) { $argList += " -Python `"$Python`"" }
    Start-Process (Get-Process -Id $PID).Path -Verb RunAs -ArgumentList $argList
    return
}

$repo   = Split-Path $PSScriptRoot -Parent
# Version of what this script sets up (tags in index.html, rights, library). Bump scripts\install.version when
# install.ps1 changes something that publishing cannot do: the editor then offers to run the install again.
$installVersion = [int]((Get-Content (Join-Path $PSScriptRoot 'install.version') -TotalCount 1).Trim())
$custom = Join-Path $Ga2v 'custom'
$utf8   = New-Object Text.UTF8Encoding($false)
. (Join-Path $PSScriptRoot 'common.ps1')

if (-not (Test-Path (Join-Path $Ga2v 'index.html'))) { throw "ga2v not found: $Ga2v" }

# 0. Theme library shared by every Windows user of the PC
New-Item -ItemType Directory -Force $Themes | Out-Null
if (-not $NoService) {
    $libRoot = Split-Path $Themes -Parent
    & icacls $libRoot /grant "$($GrantTo):(OI)(CI)M" /T /Q | Out-Null
    if ($LASTEXITCODE -eq 0) { Write-Host "Theme library shared with all users" }
    else { Write-Warning "Could not share the theme library $libRoot" }
}
Write-Host "Theme library: $Themes"
if (-not $Python) {
    $cmd = Get-Command python -ErrorAction SilentlyContinue
    if ($cmd -and $cmd.Source -notlike '*WindowsApps*') { $Python = $cmd.Source }
}
$oldThemes = Join-Path $repo 'themes'
if (-not $Python -and (Test-Path $oldThemes) -and -not (Test-Path (Join-Path $oldThemes '.migrated'))) {
    # Without Python (the editor does it otherwise): copy the old themes\ folder of the repository once
    foreach ($dir in Get-ChildItem $oldThemes -Directory) {
        $dst = Join-Path $Themes $dir.Name
        if ($dir.Name.StartsWith('.') -or (Test-Path $dst) -or -not (Test-Path (Join-Path $dir.FullName 'theme.json'))) { continue }
        Copy-Item $dir.FullName $dst -Recurse
        Write-Host "Theme copied to the library: $($dir.Name)"
    }
    [IO.File]::WriteAllText((Join-Path $oldThemes '.migrated'), "Themes copied to $Themes`n", $utf8)
}

# 1. Collect and validate themes
$entries = @()
$slots = @{}
foreach ($dir in Get-ChildItem $Themes -Directory) {
    $file = Join-Path $dir.FullName 'theme.json'
    if ($dir.Name.StartsWith('.') -or -not (Test-Path $file)) { continue }
    $raw = [IO.File]::ReadAllText($file, [Text.Encoding]::UTF8)
    try { $t = $raw | ConvertFrom-Json } catch { throw "Invalid JSON in $file : $($_.Exception.Message)" }
    $id = if ($t.id) { $t.id } else { $dir.Name }
    if ($t.slot) {
        if ($slots[$t.slot]) { Write-Warning "Slot '$($t.slot)' already used by '$($slots[$t.slot])': '$id' ignored for that slot" }
        else { $slots[$t.slot] = $id }
    }
    $entries += [pscustomobject]@{ Id = $id; Dir = $dir; Slot = $t.slot; Raw = $raw.Trim() }
    Write-Host ("Theme {0,-20} slot: {1}" -f $id, $(if ($t.slot) { $t.slot } else { '(none)' }))
}
if (-not $entries -and -not $Python) { throw "No theme found in $Themes" }

# 2. Stop L-Connect while files change
if (-not $NoService) { Stop-LConnect }

# 3. Runtime + themes
if (Test-Path $custom) { Remove-Item $custom -Recurse -Force }
New-Item -ItemType Directory -Force $custom | Out-Null
Copy-Item (Join-Path $repo 'runtime\hs-engine.js'), (Join-Path $repo 'runtime\hs-loader.js') $custom

$generated = $false
if ($Python) {
    try {
        & $Python -I (Join-Path $repo 'tools\publish.py') --ga2v $Ga2v --themes $Themes --force
        if ($LASTEXITCODE -eq 0) { $generated = $true } else { Write-Warning "publish.py failed, using the PowerShell generator" }
    } catch { Write-Warning "Python not usable ($Python), using the PowerShell generator" }
}
if (-not $generated) {
    # Fallback without Python (same layout as tools/publish.py, without the editor's status file)
    $stamp = (Get-Date).ToString('yyyyMMddHHmmss') + '-ps'
    $pubDir = "themes-$stamp"
    New-Item -ItemType Directory -Force (Join-Path $custom $pubDir) | Out-Null
    $js = New-Object Text.StringBuilder
    [void]$js.AppendLine('// Generated by scripts/install.ps1 - do not edit, edit the theme in the editor instead')
    [void]$js.AppendLine("window.HS_VERSION = `"$stamp`";")
    [void]$js.AppendLine('window.HS_THEMES = [')
    # shared media (whole folder: this fallback does not look for the files the themes use)
    $media = Join-Path (Split-Path $Themes -Parent) 'media'
    if (Test-Path $media) { Copy-Item $media (Join-Path (Join-Path $custom $pubDir) '_shared') -Recurse -Force }
    foreach ($e in $entries) {
        Copy-Item $e.Dir.FullName (Join-Path $custom $pubDir) -Recurse -Force
        $slotJson = if ($e.Slot -and $slots[$e.Slot] -eq $e.Id) { '"' + $e.Slot + '"' } else { 'null' }
        [void]$js.AppendLine("  { id: `"$($e.Id)`", slot: $slotJson, base: `"custom/$pubDir/$($e.Dir.Name)/`", shared: `"custom/$pubDir/_shared/`", theme: $($e.Raw) },")
    }
    [void]$js.AppendLine('];')
    [IO.File]::WriteAllText((Join-Path $custom 'themes.js'), $js.ToString(), $utf8)
    $eng = (Get-FileHash (Join-Path $custom 'hs-engine.js') -Algorithm SHA1).Hash.ToLower()
    $ldr = (Get-FileHash (Join-Path $custom 'hs-loader.js') -Algorithm SHA1).Hash.ToLower()
    [IO.File]::WriteAllText((Join-Path $custom 'version.js'), "window.HS_LIVE = {`"themes`": `"$stamp`", `"engine`": `"$eng`", `"loader`": `"$ldr`"};`n", $utf8)
}
Write-Host "Runtime and theme(s) copied to $custom"

# Later updates without admin rights: every user may write in custom\
if (-not $NoService) {
    & icacls $custom /grant "$($GrantTo):(OI)(CI)M" /T /Q | Out-Null
    if ($LASTEXITCODE -eq 0) { Write-Host "Write access to custom\ given to all users (publishing from the editor needs no admin rights)" }
    else { Write-Warning "Could not give write access to custom\ : publishing will need this script again" }
}

# 4. index.html
$idxPath = Join-Path $Ga2v 'index.html'
$idx = Remove-HSTags ([IO.File]::ReadAllText($idxPath, [Text.Encoding]::UTF8))
$idx = $idx -replace '</head>', ($HSTags + '</head>')
[IO.File]::WriteAllText($idxPath, $idx, $utf8)
Write-Host "index.html patched"

# Installed version, read by the editor (tools/publish.py) to offer an update when install.ps1 changes
$info = [ordered]@{ version = $installVersion; installedAt = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss');
                    themesDir = $Themes; grantTo = $GrantTo; by = [Security.Principal.WindowsIdentity]::GetCurrent().Name }
[IO.File]::WriteAllText((Join-Path $custom 'install.json'), (ConvertTo-Json $info), $utf8)
Write-Host "Install version $installVersion"

# 5. Restart
if (-not $NoService) { Start-LConnectService }
Write-Host "`nDone. In L-Connect 3 > HydroShift LCD > Style Express, pick the slot of your theme." -ForegroundColor Green
Write-Host "Next changes: 'Publish to screen' in the editor (no admin rights, no restart)." -ForegroundColor Green
