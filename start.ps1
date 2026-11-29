<#
.SYNOPSIS
    Starts Valley Centia Storefront, Admin Panel, and OMS Panel simultaneously on separate ports.

.DESCRIPTION
    Launches three independent Next.js development servers:
      - Storefront:  http://localhost:3000
      - Admin Panel: http://localhost:3001
      - OMS Panel:   http://localhost:3002

.PARAMETER OpenBrowser
    Automatically opens the three URLs in your default web browser after launching.

.PARAMETER KillExisting
    Kills any processes currently listening on ports 3000, 3001, or 3002 before starting.
#>

[CmdletBinding()]
param(
    [switch]$OpenBrowser,
    [switch]$KillExisting
)

$ErrorActionPreference = 'Stop'
$rootDir = $PSScriptRoot
if (-not $rootDir) { $rootDir = Get-Location }

Write-Host ""
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "         Valley Centia -- Multi-Service Launcher           " -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host ""

# 1. Check Node.js and npm
try {
    $nodeVer = node -v
    Write-Host "[OK] Node.js detected: $nodeVer" -ForegroundColor Green
} catch {
    Write-Error "Node.js is not found in PATH. Please install Node.js (v20+) and retry."
    exit 1
}

# 2. Service Definitions
$services = @(
    @{
        Name    = "Storefront"
        Port    = 3000
        Dir     = $rootDir
        Command = "npm run dev -- -p 3000"
        Url     = "http://localhost:3000"
        Color   = "Cyan"
    },
    @{
        Name    = "Admin Panel"
        Port    = 3001
        Dir     = Join-Path $rootDir "admin-panel"
        Command = "npm run dev"
        Url     = "http://localhost:3001"
        Color   = "Yellow"
    },
    @{
        Name    = "OMS Panel"
        Port    = 3002
        Dir     = Join-Path $rootDir "oms-panel"
        Command = "npm run dev"
        Url     = "http://localhost:3002"
        Color   = "Magenta"
    }
)

# 3. Check node_modules in each directory
foreach ($svc in $services) {
    $nmPath = Join-Path $svc.Dir "node_modules"
    if (-not (Test-Path $nmPath)) {
        Write-Warning "node_modules missing in '$($svc.Dir)'! Running 'npm install'..."
        Push-Location $svc.Dir
        try {
            npm install
        } finally {
            Pop-Location
        }
    }
}

# 4. Handle Port Conflicts
$portsToCheck = $services | ForEach-Object { $_.Port }
foreach ($port in $portsToCheck) {
    try {
        $conn = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
        if ($conn) {
            $pids = $conn | Select-Object -ExpandProperty OwningProcess -Unique
            foreach ($p in $pids) {
                if ($KillExisting) {
                    Write-Host "[!] Port $port is in use by PID $p. Terminating process..." -ForegroundColor Yellow
                    Stop-Process -Id $p -Force -ErrorAction SilentlyContinue
                } else {
                    Write-Warning "Port $port is currently in use by process PID $p."
                    Write-Host "    Tip: Rerun with '-KillExisting' or run: Stop-Process -Id $p -Force" -ForegroundColor DarkGray
                }
            }
        }
    } catch {
        # NetTCPConnection may throw if non-admin or unavailable; continue gracefully
    }
}

# 5. Launch Each Service in a Dedicated Terminal Window
Write-Host ""
Write-Host "Starting services in dedicated terminal windows..." -ForegroundColor Cyan

foreach ($svc in $services) {
    $title = "Valley Centia - $($svc.Name) (Port $($svc.Port))"
    $escapedDir = $svc.Dir.Replace("'", "''")
    $cmd = $svc.Command

    # PowerShell command to set window title, navigate to directory, and execute the dev command
    $psScript = @"
`$host.UI.RawUI.WindowTitle = '$title'
Set-Location '$escapedDir'
Write-Host '====================================================' -ForegroundColor $($svc.Color)
Write-Host ' Starting $($svc.Name) on $($svc.Url)' -ForegroundColor $($svc.Color)
Write-Host ' Directory: $escapedDir' -ForegroundColor DarkGray
Write-Host ' Command:   $cmd' -ForegroundColor DarkGray
Write-Host '====================================================' -ForegroundColor $($svc.Color)
Write-Host ''
$cmd
"@

    Start-Process powershell.exe -ArgumentList "-NoExit", "-Command", $psScript -WorkingDirectory $svc.Dir
    Write-Host "  -> Launched $($svc.Name) on port $($svc.Port)" -ForegroundColor Green
    Start-Sleep -Milliseconds 400
}

Write-Host ""
Write-Host "==========================================================" -ForegroundColor Green
Write-Host "              All 3 Services Are Starting                 " -ForegroundColor Green
Write-Host "==========================================================" -ForegroundColor Green
Write-Host "  Storefront:   http://localhost:3000" -ForegroundColor Cyan
Write-Host "  Admin Panel:  http://localhost:3001" -ForegroundColor Yellow
Write-Host "  OMS Panel:    http://localhost:3002" -ForegroundColor Magenta
Write-Host "==========================================================" -ForegroundColor Green
Write-Host "  Tip: Press Ctrl+C in any individual window to stop it.  " -ForegroundColor DarkGray
Write-Host ""

if ($OpenBrowser) {
    Write-Host "Opening services in default browser..." -ForegroundColor Cyan
    Start-Sleep -Seconds 2
    Start-Process "http://localhost:3000"
    Start-Process "http://localhost:3001"
    Start-Process "http://localhost:3002"
}

