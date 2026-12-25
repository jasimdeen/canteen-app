param(
    [switch]$NoBrowser,
    [switch]$CheckOnly
)

$ErrorActionPreference = "Stop"

# Ensure we run from the folder containing app.py
$AppDir = $PSScriptRoot
Set-Location -LiteralPath $AppDir

$HostName = if ($env:HOST) { $env:HOST } else { "127.0.0.1" }
$BrowseHost = if ($HostName -eq "0.0.0.0" -or $HostName -eq "::") { "127.0.0.1" } else { $HostName }
$DefaultPort = 5000
if ($env:PORT) {
    $parsedPort = 0
    if ([int]::TryParse($env:PORT, [ref]$parsedPort) -and $parsedPort -ge 1 -and $parsedPort -le 65535) {
        $DefaultPort = $parsedPort
    }
}

try {
    $Host.UI.RawUI.WindowTitle = "Anna Adarsh College for Women - College Canteen"
} catch {}

Write-Host ""
Write-Host "  ================================================" -ForegroundColor DarkYellow
Write-Host "    Anna Adarsh College for Women - College Canteen" -ForegroundColor Yellow
Write-Host "    One-Click Local Launcher" -ForegroundColor Gray
Write-Host "  ================================================" -ForegroundColor DarkYellow
Write-Host ""

function Test-PortInUse {
    param([string]$TargetHost, [int]$Port)
    $client = New-Object System.Net.Sockets.TcpClient
    try {
        $iar = $client.BeginConnect($TargetHost, $Port, $null, $null)
        $connected = $iar.AsyncWaitHandle.WaitOne(250, $false)
        if ($connected) {
            try { $client.EndConnect($iar) } catch { return $false }
            return $true
        }
        return $false
    } catch {
        return $false
    } finally {
        $client.Close()
    }
}

function Test-IsCanteenRunning {
    param([string]$TargetHost, [int]$Port)
    try {
        $req = [System.Net.HttpWebRequest]::Create("http://${TargetHost}:${Port}/login")
        $req.Timeout = 1500
        $req.ReadWriteTimeout = 1500
        $req.AllowAutoRedirect = $true
        $resp = $req.GetResponse()
        try {
            $reader = New-Object System.IO.StreamReader($resp.GetResponseStream())
            $body = $reader.ReadToEnd()
            $reader.Close()
            return ($body -match "Adarsh" -or $body -match "canteen")
        } finally {
            $resp.Close()
        }
    } catch {
        return $false
    }
}

function Open-LocalUrl {
    param([string]$Url)
    if ($NoBrowser) {
        Write-Host "  [Info] Browser auto-open skipped (-NoBrowser). URL: $Url" -ForegroundColor Gray
        return
    }
    try {
        Start-Process $Url | Out-Null
    } catch {
        Write-Host "  [Warning] Could not open browser automatically. Please open: $Url" -ForegroundColor Yellow
    }
}

# 1. Check if the app is already running on the default port
if (-not $CheckOnly -and (Test-PortInUse -TargetHost $BrowseHost -Port $DefaultPort)) {
    if (Test-IsCanteenRunning -TargetHost $BrowseHost -Port $DefaultPort) {
        $existingUrl = "http://${BrowseHost}:${DefaultPort}"
        Write-Host "  [OK] Anna Adarsh College for Women - College Canteen is already running!" -ForegroundColor Green
        Write-Host "       Opening $existingUrl in your browser..." -ForegroundColor Cyan
        Open-LocalUrl -Url $existingUrl
        Start-Sleep -Seconds 2
        exit 0
    }
}

# 2. Helper to validate a candidate Python executable
function Test-PythonCandidate {
    param(
        [string]$ExePath,
        [string[]]$PrefixArgs = @()
    )
    if (-not $ExePath) { return $null }
    if ($ExePath -like "*\WindowsApps\python*.exe") {
        # Skip Microsoft Store alias stubs unless they genuinely execute Python
    }
    if ($ExePath -eq "C:\Windows\System32\py") {
        return $null
    }
    try {
        $prevEAP = $ErrorActionPreference
        $ErrorActionPreference = "Continue"
        try {
            $output = & $ExePath @PrefixArgs -c "import sys; print(str(sys.version_info[0])+'.'+str(sys.version_info[1])+'.'+str(sys.version_info[2])+'|'+sys.executable)" 2>$null
            $code = $LASTEXITCODE
        } finally {
            $ErrorActionPreference = $prevEAP
        }
        if ($code -ne 0 -or -not $output) { return $null }
        $line = ($output | Select-Object -Last 1).ToString().Trim()
        $parts = $line -split "\|", 2
        if ($parts.Count -lt 2) { return $null }
        $ver = [version]$parts[0]
        if ($ver -ge [version]"3.9.0") {
            return @{
                Exe     = $parts[1].Trim()
                Version = $parts[0]
            }
        }
    } catch {
        return $null
    }
    return $null
}

function Find-SystemPython {
    # A. PATH commands (python, python3)
    foreach ($cmdName in @("python", "python3")) {
        $cmds = Get-Command $cmdName -All -ErrorAction SilentlyContinue
        foreach ($cmd in $cmds) {
            if ($cmd.Source) {
                $found = Test-PythonCandidate -ExePath $cmd.Source
                if ($found) { return $found }
            }
        }
    }

    # B. Python Launcher (py.exe), avoiding any stub file named C:\Windows\System32\py
    $pyLaunchers = @(
        (Join-Path $env:WINDIR "py.exe"),
        (Join-Path $env:LOCALAPPDATA "Programs\Python\Launcher\py.exe"),
        (Join-Path $env:LOCALAPPDATA "Microsoft\WindowsApps\py.exe")
    )
    foreach ($launcher in $pyLaunchers) {
        if ($launcher -and (Test-Path -LiteralPath $launcher -PathType Leaf)) {
            $found = Test-PythonCandidate -ExePath $launcher -PrefixArgs @("-3")
            if ($found) { return $found }
        }
    }

    # C. Common Windows Python install locations (newest first)
    $searchPatterns = @(
        (Join-Path $env:LOCALAPPDATA "Python\pythoncore-*\python.exe"),
        (Join-Path $env:LOCALAPPDATA "Programs\Python\Python*\python.exe"),
        (Join-Path $env:ProgramFiles "Python*\python.exe"),
        "C:\Python*\python.exe"
    )
    if (${env:ProgramFiles(x86)}) {
        $searchPatterns += (Join-Path ${env:ProgramFiles(x86)} "Python*\python.exe")
    }

    $candidates = @()
    foreach ($pattern in $searchPatterns) {
        $matches = Get-Item -Path $pattern -ErrorAction SilentlyContinue
        if ($matches) { $candidates += $matches }
    }
    $candidates = $candidates | Sort-Object FullName -Descending

    foreach ($cand in $candidates) {
        $found = Test-PythonCandidate -ExePath $cand.FullName
        if ($found) { return $found }
    }

    return $null
}

function Install-PythonWithWinget {
    $winget = Get-Command winget -ErrorAction SilentlyContinue
    if (-not $winget) {
        return $false
    }
    Write-Host "  [Setup] Python 3 was not found. Attempting automatic install via winget..." -ForegroundColor Yellow
    & $winget.Source install -e --id Python.Python.3.12 --scope user --accept-package-agreements --accept-source-agreements
    return ($LASTEXITCODE -eq 0)
}

# 3. Validate or create virtual environment
$VenvDir = Join-Path $AppDir "venv"
$VenvPython = Join-Path $VenvDir "Scripts\python.exe"
$ReqFile = Join-Path $AppDir "requirements.txt"
$ReqStamp = Join-Path $VenvDir ".requirements.sha256"

$venvOk = $false
if (Test-Path -LiteralPath $VenvPython -PathType Leaf) {
    $probe = Test-PythonCandidate -ExePath $VenvPython
    if ($probe) {
        $venvOk = $true
        Write-Host "  [1/3] Virtual environment ready (Python $($probe.Version))." -ForegroundColor Green
    } else {
        Write-Host "  [Setup] Existing virtual environment is broken or moved. Recreating..." -ForegroundColor Yellow
    }
}

if (-not $venvOk) {
    $sysPython = Find-SystemPython
    if (-not $sysPython) {
        $installed = Install-PythonWithWinget
        if ($installed) {
            # Refresh PATH in current session and re-scan
            $env:Path = [System.Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path", "User")
            $sysPython = Find-SystemPython
        }
    }

    if (-not $sysPython) {
        Write-Host ""
        Write-Host "  [Error] Python 3.9 or newer is required, but was not found on this PC." -ForegroundColor Red
        Write-Host "          Please install Python from: https://www.python.org/downloads/" -ForegroundColor Yellow
        Write-Host "          Tip: Check 'Add python.exe to PATH' during setup, then run this again." -ForegroundColor Yellow
        Write-Host ""
        exit 1
    }

    Write-Host "  [1/3] Creating virtual environment using Python $($sysPython.Version)..." -ForegroundColor Cyan
    Write-Host "        ($($sysPython.Exe))" -ForegroundColor DarkGray

    if (Test-Path -LiteralPath $VenvDir) {
        Remove-Item -LiteralPath $VenvDir -Recurse -Force
    }
    & $sysPython.Exe -m venv $VenvDir
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $VenvPython -PathType Leaf)) {
        Write-Host "  [Error] Failed to create virtual environment." -ForegroundColor Red
        exit 1
    }
    Write-Host "        Virtual environment created." -ForegroundColor Green
}

# 4. Verify pip and install all requirements from requirements.txt
if (-not (Test-Path -LiteralPath $ReqFile -PathType Leaf)) {
    Write-Host "  [Error] requirements.txt not found in $AppDir" -ForegroundColor Red
    exit 1
}

$reqHash = (Get-FileHash -LiteralPath $ReqFile -Algorithm SHA256).Hash
$installedHash = if (Test-Path -LiteralPath $ReqStamp -PathType Leaf) {
    (Get-Content -LiteralPath $ReqStamp -Raw).Trim()
} else {
    ""
}

# Always verify packages directly via importlib.metadata (works offline if already satisfied)
$checkScript = @'
import importlib.metadata as md
import pathlib, sys

req_path = pathlib.Path(sys.argv[1])
lines = [l.split("#", 1)[0].strip() for l in req_path.read_text(encoding="utf-8").splitlines()]
reqs = [l for l in lines if l and not l.startswith("-")]

try:
    from pip._vendor.packaging.requirements import Requirement
except Exception:
    sys.exit(2)

missing = []
for raw in reqs:
    try:
        req = Requirement(raw)
        ver = md.version(req.name)
        if req.specifier and not req.specifier.contains(ver, prereleases=True):
            missing.append(f"{raw} (found {ver})")
    except Exception:
        missing.append(raw)

if missing:
    print("MISSING:" + ", ".join(missing))
    sys.exit(1)
sys.exit(0)
'@

$needInstall = $false
$prevEAP = $ErrorActionPreference
$ErrorActionPreference = "Continue"
try {
    $null = $checkScript | & $VenvPython - $ReqFile 2>$null
    $checkExit = $LASTEXITCODE
} finally {
    $ErrorActionPreference = $prevEAP
}

if ($checkExit -eq 0) {
    if ($installedHash -ne $reqHash) {
        Set-Content -LiteralPath $ReqStamp -Value $reqHash -NoNewline
    }
    Write-Host "  [2/3] All requirements are already installed." -ForegroundColor Green
} else {
    $needInstall = $true
}

if ($needInstall) {
    Write-Host "  [2/3] Installing requirements from requirements.txt..." -ForegroundColor Cyan
    $prevEAP = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        & $VenvPython -m pip --version 1>$null 2>$null
        $pipExit = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $prevEAP
    }
    if ($pipExit -ne 0) {
        Write-Host "        Bootstrapping pip..." -ForegroundColor DarkGray
        & $VenvPython -m ensurepip --upgrade
        if ($LASTEXITCODE -ne 0) {
            Write-Host "  [Error] Could not set up pip inside the virtual environment." -ForegroundColor Red
            exit 1
        }
    }

    & $VenvPython -m pip install --disable-pip-version-check -r $ReqFile
    if ($LASTEXITCODE -ne 0) {
        Write-Host ""
        Write-Host "  [Error] Failed to install packages from requirements.txt." -ForegroundColor Red
        Write-Host "          Check your internet connection and try again." -ForegroundColor Yellow
        Write-Host ""
        exit 1
    }
    Set-Content -LiteralPath $ReqStamp -Value $reqHash -NoNewline
    Write-Host "        Requirements installed successfully." -ForegroundColor Green
}

# Quick sanity check that the Flask app imports cleanly
$prevEAP = $ErrorActionPreference
$ErrorActionPreference = "Continue"
try {
    & $VenvPython -c "import app; app.create_app()" 1>$null 2>$null
    $importExit = $LASTEXITCODE
} finally {
    $ErrorActionPreference = $prevEAP
}
if ($importExit -ne 0) {
    Write-Host "  [Error] app.py failed to load. Running diagnostic:" -ForegroundColor Red
    & $VenvPython -c "import app; app.create_app()"
    exit 1
}

if ($CheckOnly) {
    Write-Host "  [3/3] Environment check passed! Ready to launch." -ForegroundColor Green
    exit 0
}

# 5. Choose a free port (default 5000, fallback 5001..5020 if another app uses 5000)
$Port = $DefaultPort
if (Test-PortInUse -TargetHost $BrowseHost -Port $Port) {
    $foundFree = $false
    for ($p = $DefaultPort + 1; $p -le $DefaultPort + 20; $p++) {
        if (-not (Test-PortInUse -TargetHost $BrowseHost -Port $p)) {
            Write-Host "  [Info] Port $DefaultPort is busy (another app). Using port $p instead." -ForegroundColor Yellow
            $Port = $p
            $foundFree = $true
            break
        }
    }
    if (-not $foundFree) {
        Write-Host "  [Error] Ports $DefaultPort to $($DefaultPort + 20) are all busy." -ForegroundColor Red
        exit 1
    }
}

$Url = "http://${BrowseHost}:${Port}"
$env:HOST = $HostName
$env:PORT = "$Port"

Write-Host "  [3/3] Starting local server at $Url ..." -ForegroundColor Cyan
Write-Host "        Your browser will open automatically once ready." -ForegroundColor Gray
Write-Host "        Keep this window open while using the app." -ForegroundColor Gray
Write-Host "        Press Ctrl+C or close this window to stop the server." -ForegroundColor Gray
Write-Host ""

# 6. Start a tiny hidden waiter that opens the browser as soon as the server responds
if (-not $NoBrowser) {
    $waitScript = @"
`$url = '$Url'
for (`$i = 0; `$i -lt 120; `$i++) {
    try {
        `$req = [System.Net.HttpWebRequest]::Create(`$url + '/login')
        `$req.Timeout = 1000
        `$resp = `$req.GetResponse()
        `$resp.Close()
        Start-Process `$url
        break
    } catch {
        Start-Sleep -Milliseconds 250
    }
}
"@
    $encoded = [Convert]::ToBase64String([System.Text.Encoding]::Unicode.GetBytes($waitScript))
    Start-Process -FilePath "powershell.exe" -ArgumentList @("-NoProfile", "-WindowStyle", "Hidden", "-EncodedCommand", $encoded) | Out-Null
}

# 7. Run the Flask server in this window
& $VenvPython (Join-Path $AppDir "app.py")
$serverExit = $LASTEXITCODE
if ($serverExit -ne 0) {
    Write-Host ""
    Write-Host "  [Error] Server stopped unexpectedly (exit code $serverExit)." -ForegroundColor Red
    exit $serverExit
}
