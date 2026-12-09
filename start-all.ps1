$ErrorActionPreference = "Stop"

$lanIps = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
  Where-Object {
    $_.IPAddress -notlike "127.*" -and
    $_.IPAddress -notlike "169.254.*" -and
    $_.PrefixOrigin -ne "WellKnown"
  } |
  Select-Object -ExpandProperty IPAddress -Unique

Write-Host "Starting Tactica backend (0.0.0.0:8000) and frontend (0.0.0.0:5173)..." -ForegroundColor Green
if ($lanIps) {
  Write-Host "Open on Xiaomi Pad 7 / phone over the same Wi-Fi:" -ForegroundColor Cyan
  foreach ($ip in $lanIps) {
    Write-Host "  http://$($ip):5173"
  }
}

Start-Process powershell -ArgumentList "-NoExit", "-File", (Join-Path $PSScriptRoot "start-backend.ps1")
Start-Process powershell -ArgumentList "-NoExit", "-File", (Join-Path $PSScriptRoot "start-frontend.ps1")
