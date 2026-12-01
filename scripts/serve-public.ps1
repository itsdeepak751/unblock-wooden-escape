# Start the production preview and a public Cloudflare tunnel as detached
# processes, so they keep running even if the editor/session restarts.
#
#   powershell -ExecutionPolicy Bypass -File scripts/serve-public.ps1
#
# Prints the public https URL and writes it to .toolchain/tunnel-url.txt.
param(
  [int]$Port = 4173
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$logDir = Join-Path $root '.toolchain'
New-Item -ItemType Directory -Force $logDir | Out-Null

function Test-Port {
  param([int]$p)
  return [bool](Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue)
}

# 1. Preview server (reuse if something already listens on the port).
if (-not (Test-Port $Port)) {
  $vite = Join-Path $root 'node_modules\vite\bin\vite.js'
  if (-not (Test-Path $vite)) { throw "vite not found at $vite; run npm install" }
  $node = (Get-Command node).Source
  Start-Process -FilePath $node `
    -ArgumentList @($vite, 'preview', '--host', '0.0.0.0', '--port', "$Port", '--strictPort') `
    -WorkingDirectory $root -WindowStyle Hidden `
    -RedirectStandardOutput (Join-Path $logDir 'preview.log') `
    -RedirectStandardError (Join-Path $logDir 'preview.err.log')
  for ($i = 0; $i -lt 40; $i++) {
    Start-Sleep -Milliseconds 500
    if (Test-Port $Port) { break }
  }
}
if (-not (Test-Port $Port)) { throw "preview server did not start on port $Port" }
Write-Output "preview: http://127.0.0.1:$Port (detached)"

# 2. Stop stale tunnels, then start a fresh one detached.
Get-Process cloudflared -ErrorAction SilentlyContinue | Stop-Process -Force

$cf = Join-Path $root '.toolchain\cloudflared.exe'
if (-not (Test-Path $cf)) { throw "cloudflared not found at $cf" }
$cfLog = Join-Path $logDir 'cloudflared-run.log'
if (Test-Path $cfLog) { Remove-Item $cfLog -Force }

Start-Process -FilePath $cf `
  -ArgumentList @('tunnel', '--url', "http://127.0.0.1:$Port", '--no-autoupdate', '--logfile', $cfLog, '--loglevel', 'info') `
  -WorkingDirectory $root -WindowStyle Hidden

$url = ''
for ($i = 0; $i -lt 80; $i++) {
  Start-Sleep -Milliseconds 500
  if (Test-Path $cfLog) {
    $url = [regex]::Match((Get-Content $cfLog -Raw), 'https://[a-z0-9-]+\.trycloudflare\.com').Value
    if ($url) { break }
  }
}
if (-not $url) { throw "tunnel URL not found in $cfLog" }

Set-Content -Path (Join-Path $logDir 'tunnel-url.txt') -Value $url
Write-Output "public:  $url"
