$ErrorActionPreference = 'Stop'

# Build a Windows installer from the local package with Inno Setup 6.
# Requires Inno Setup 6: https://jrsoftware.org/isdl.php
# Optional signing: set SIGN_CERT_PFX (path to .pfx) and SIGN_CERT_PASS.
# Without a certificate, the installer is built unsigned.

$root = $PSScriptRoot
$stage = Join-Path $root 'dist\DataSonar-Local'
$iss = Join-Path $root 'installer\DataSonar.iss'
$version = '1.0.0'
$exePath = Join-Path $root "dist\DataSonar-Setup-$version.exe"

if (-not (Test-Path $stage)) {
    Write-Host "[installer] Staging folder missing. Building the local package first..." -ForegroundColor Yellow
    & (Join-Path $root 'package-datasonar.ps1')
}

$candidates = @(
    (Join-Path $env:LOCALAPPDATA 'Programs\Inno Setup 6\ISCC.exe'),
    (Join-Path ${env:ProgramFiles(x86)} 'Inno Setup 6\ISCC.exe'),
    (Join-Path $env:ProgramFiles 'Inno Setup 6\ISCC.exe')
)
$iscc = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $iscc) {
    $cmd = Get-Command ISCC.exe -ErrorAction SilentlyContinue
    if ($cmd) { $iscc = $cmd.Source }
}

if (-not $iscc) {
    Write-Host "[installer] Inno Setup 6 was not found." -ForegroundColor Yellow
    Write-Host "Download and install it from https://jrsoftware.org/isdl.php, then run this script again." -ForegroundColor Yellow
    exit 1
}

Write-Host "[installer] Compiling installer with $iscc ..." -ForegroundColor Cyan
& $iscc "/DStageDir=$stage" $iss
if ($LASTEXITCODE -ne 0) {
    throw "Inno Setup failed with exit code $LASTEXITCODE"
}

if (-not (Test-Path $exePath)) {
    throw "Installer was not created at $exePath"
}

$cert = $env:SIGN_CERT_PFX
if ($cert -and (Test-Path $cert)) {
    $signtool = Get-Command signtool.exe -ErrorAction SilentlyContinue
    if (-not $signtool) {
        Write-Host "[installer] signtool.exe was not found. Install Windows SDK to sign, or sign the file later." -ForegroundColor Yellow
    } else {
        Write-Host "[installer] Signing installer..." -ForegroundColor Cyan
        & $signtool.Source sign /fd sha256 /f $cert /p $env:SIGN_CERT_PASS /tr http://timestamp.digicert.com /td sha256 $exePath
        if ($LASTEXITCODE -ne 0) {
            throw "Signing failed with exit code $LASTEXITCODE"
        }
    }
} else {
    Write-Host "[installer] Built an unsigned installer. Set SIGN_CERT_PFX and SIGN_CERT_PASS to sign it." -ForegroundColor Yellow
}

Write-Host "[installer] Done: $exePath" -ForegroundColor Green
