[CmdletBinding()]
param(
  [string]$DatabaseUrl = "postgresql://avl_test:avl_test_password@127.0.0.1:55432/avl_network_test",
  [string]$RedisUrl = "redis://:avl_test_redis_password@127.0.0.1:56379",
  [string]$SeedPassword = "AVL-Test-Only-2026!",
  [string]$Grep = "",
  [string]$Project = "",
  [switch]$SkipBuild
)

$ErrorActionPreference = "Stop"
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$nodePath = (Get-Command node.exe -ErrorAction Stop).Source

$env:DATABASE_URL = $DatabaseUrl
$env:REDIS_URL = $RedisUrl
$env:AUTH_ACCESS_TOKEN_SECRET = "e2e-access-token-secret-with-at-least-32-characters"
$env:AUTH_TOKEN_HASH_SECRET = "e2e-token-hash-secret-with-at-least-32-characters"
$env:NETWORK_TICKET_HASH_SECRET = "e2e-network-ticket-secret-separate-32-characters"
$env:AUTH_ISSUER = "avl-network-e2e"
$env:APP_URL = "https://localhost:3443"
$env:AVL_ALLOWED_ORIGINS = "https://localhost:3443"
$env:AVL_WS_PUBLIC_URL = "wss://localhost:3443/ws"
$env:AVL_WS_BIND_HOST = "127.0.0.1"
$env:NEXT_PUBLIC_AVL_WS_URL = "ws://127.0.0.1:3001"
$env:NEXT_PUBLIC_EMAIL_FLOWS_ENABLED = "true"
$env:NEXT_PUBLIC_RADAR_WEATHER_ENABLED = "false"
$env:MAIL_TRANSPORT = "disabled"
$env:DEV_SEED_PASSWORD = $SeedPassword
$env:SEED_DEVELOPMENT_ACCOUNT = "true"
$env:PLAYWRIGHT_BASE_URL = "https://localhost:3443"
$env:PLAYWRIGHT_SKIP_WEBSERVER = "true"
$env:PLAYWRIGHT_IGNORE_HTTPS_ERRORS = "true"
$env:HOSTNAME = "127.0.0.1"
$env:PORT = "3000"

Push-Location $projectRoot
$webProcess = $null
$realtimeProcess = $null
$proxyProcess = $null
$runId = [Guid]::NewGuid().ToString("N")
$webOut = Join-Path ([IO.Path]::GetTempPath()) "avl-e2e-web-$runId.out.log"
$webErr = Join-Path ([IO.Path]::GetTempPath()) "avl-e2e-web-$runId.err.log"
$realtimeOut = Join-Path ([IO.Path]::GetTempPath()) "avl-e2e-realtime-$runId.out.log"
$realtimeErr = Join-Path ([IO.Path]::GetTempPath()) "avl-e2e-realtime-$runId.err.log"
$proxyOut = Join-Path ([IO.Path]::GetTempPath()) "avl-e2e-proxy-$runId.out.log"
$proxyErr = Join-Path ([IO.Path]::GetTempPath()) "avl-e2e-proxy-$runId.err.log"
$proxyPfx = Join-Path ([IO.Path]::GetTempPath()) "avl-e2e-proxy-$runId.pfx"
$proxyPfxPassword = "avl-e2e-$runId"
$failed = $false
try {
  $occupiedPorts = @(
    Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue |
      Where-Object { $_.LocalPort -in 3000, 3001, 3443 }
  )
  if ($occupiedPorts.Count -gt 0) {
    $details = $occupiedPorts |
      ForEach-Object { "port $($_.LocalPort) (PID $($_.OwningProcess))" }
    throw "Production E2E ports are already occupied: $($details -join ', ')."
  }

  if (-not $SkipBuild) {
    & npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw "Production build failed." }
  }

  $env:NODE_ENV = "test"
  & npm.cmd run db:seed
  if ($LASTEXITCODE -ne 0) { throw "Isolated E2E account seed failed." }
  & $nodePath "node_modules/tsx/dist/cli.mjs" "scripts/bootstrap-live-content.ts"
  if ($LASTEXITCODE -ne 0) { throw "Isolated E2E content seed failed." }
  $env:NODE_ENV = "production"

  $standaloneRoot = Join-Path $projectRoot ".next/standalone"
  $standaloneNextRoot = Join-Path $standaloneRoot ".next"
  if (Test-Path -LiteralPath (Join-Path $projectRoot "public")) {
    Copy-Item `
      -LiteralPath (Join-Path $projectRoot "public") `
      -Destination $standaloneRoot `
      -Recurse `
      -Force
  }
  Copy-Item `
    -LiteralPath (Join-Path $projectRoot ".next/static") `
    -Destination $standaloneNextRoot `
    -Recurse `
    -Force

  $webProcess = Start-Process `
    -FilePath $nodePath `
    -ArgumentList ".next/standalone/server.js" `
    -WorkingDirectory $projectRoot `
    -WindowStyle Hidden `
    -RedirectStandardOutput $webOut `
    -RedirectStandardError $webErr `
    -PassThru
  $realtimeProcess = Start-Process `
    -FilePath $nodePath `
    -ArgumentList "node_modules/tsx/dist/cli.mjs", "src/realtime/server.ts" `
    -WorkingDirectory $projectRoot `
    -WindowStyle Hidden `
    -RedirectStandardOutput $realtimeOut `
    -RedirectStandardError $realtimeErr `
    -PassThru

  & dotnet dev-certs https `
    --export-path $proxyPfx `
    --password $proxyPfxPassword
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $proxyPfx)) {
    throw "Unable to create the isolated E2E TLS certificate."
  }
  $env:AVL_E2E_PROXY_PFX = $proxyPfx
  $env:AVL_E2E_PROXY_PFX_PASSWORD = $proxyPfxPassword
  $proxyProcess = Start-Process `
    -FilePath $nodePath `
    -ArgumentList "scripts/security-e2e-proxy.mjs" `
    -WorkingDirectory $projectRoot `
    -WindowStyle Hidden `
    -RedirectStandardOutput $proxyOut `
    -RedirectStandardError $proxyErr `
    -PassThru

  $deadline = (Get-Date).AddSeconds(45)
  do {
    try {
      $webReady =
        (Invoke-WebRequest -Uri "http://127.0.0.1:3000/" -UseBasicParsing -TimeoutSec 2).StatusCode -eq 200
    } catch {
      $webReady = $false
    }
    $realtimeReady = Test-NetConnection -ComputerName 127.0.0.1 -Port 3001 -InformationLevel Quiet
    $proxyReady = Test-NetConnection -ComputerName 127.0.0.1 -Port 3443 -InformationLevel Quiet
    if ($webReady -and $realtimeReady -and $proxyReady) { break }
    Start-Sleep -Seconds 2
  } while ((Get-Date) -lt $deadline)

  if (-not ($webReady -and $realtimeReady -and $proxyReady)) {
    throw "Production E2E services did not become ready."
  }

  function Clear-IsolatedE2eRateLimits {
    $env:AVL_E2E_REDIS_RESET_ALLOWED = "true"
    & $nodePath "scripts/reset-security-e2e-rate-limits.mjs"
    if ($LASTEXITCODE -ne 0) {
      throw "Unable to reset isolated E2E rate-limit state."
    }
  }

  if (-not $Project -and -not $Grep) {
    $projectGroups = @(
      @("public-375", "public-768", "public-1440", "public-1920"),
      @("workflows-chromium"),
      @("radar-mobile-375")
    )
    foreach ($projectGroup in $projectGroups) {
      Clear-IsolatedE2eRateLimits
      $playwrightArguments = @("test")
      foreach ($projectName in $projectGroup) {
        $playwrightArguments += @("--project", $projectName)
      }
      & (Join-Path $projectRoot "node_modules/.bin/playwright.cmd") @playwrightArguments
      if ($LASTEXITCODE -ne 0) { throw "Playwright E2E suite failed." }
    }
  } else {
    Clear-IsolatedE2eRateLimits
    $playwrightArguments = @("test")
    if ($Grep) { $playwrightArguments += @("--grep", $Grep) }
    if ($Project) { $playwrightArguments += @("--project", $Project) }
    & (Join-Path $projectRoot "node_modules/.bin/playwright.cmd") @playwrightArguments
    if ($LASTEXITCODE -ne 0) { throw "Playwright E2E suite failed." }
  }
} catch {
  $failed = $true
  throw
} finally {
  if ($failed) {
    foreach ($logFile in @($webOut, $webErr, $realtimeOut, $realtimeErr, $proxyOut, $proxyErr)) {
      if (Test-Path -LiteralPath $logFile) {
        Write-Host "=== $([IO.Path]::GetFileName($logFile)) ==="
        Get-Content -LiteralPath $logFile | Select-Object -Last 200
      }
    }
  }
  foreach ($process in @($proxyProcess, $realtimeProcess, $webProcess)) {
    if ($null -ne $process -and -not $process.HasExited) {
      Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
      try {
        [void]$process.WaitForExit(5000)
      } catch {
        Write-Warning "E2E process $($process.Id) did not report exit cleanly."
      }
    }
  }
  foreach ($logFile in @($webOut, $webErr, $realtimeOut, $realtimeErr, $proxyOut, $proxyErr)) {
    if (Test-Path -LiteralPath $logFile) {
      Remove-Item -LiteralPath $logFile -Force -ErrorAction SilentlyContinue
    }
  }
  if (Test-Path -LiteralPath $proxyPfx) {
    Remove-Item -LiteralPath $proxyPfx -Force
  }
  Pop-Location
}
