<#
  Makes the disposable-suite engine reachable before running any suite.

  Docker Desktop on this workstation crashes at startup on stale Unix sockets that live on the
  Windows filesystem: %LOCALAPPDATA%\Docker\run\{dockerInference,userAnalyticsOtlpHttp.sock,
  dockerEthernetVfkit} and %LOCALAPPDATA%\docker-secrets-engine\engine.sock. Windows sees them as
  reparse points it cannot delete ("The file cannot be accessed by the system"), the backend aborts
  with "initializing Inference manager: listening on unix://C:/...", and the WSL engine never starts
  - which cost time on 2026-09-28 and again on 2026-09-29. They are removable only from inside WSL,
  so this script does that, starts Docker Desktop, and waits for the engine.

  Idempotent: if the engine already answers, it does nothing. It removes only the named stale runtime
  sockets - never a container, image or volume.
#>
[CmdletBinding()]
param([int]$TimeoutSeconds = 240)

# The docker CLI writes its "cannot connect" message to stderr, so keep continuing errors from
# aborting the script and decide from the exit code instead.
$ErrorActionPreference = 'Continue'

function Get-EngineVersion {
  $output = (& docker version --format '{{.Server.Version}}' 2>$null | Out-String).Trim()
  if ($LASTEXITCODE -eq 0 -and $output) { return $output }
  return $null
}

$version = Get-EngineVersion
if ($version) { Write-Output "Docker engine already reachable: $version"; exit 0 }

Write-Output 'Docker engine is not reachable; clearing stale WSL runtime sockets.'
$windows = $env:LOCALAPPDATA
$wslBase = '/mnt/' + $windows.Substring(0, 1).ToLower() + '/' + ($windows.Substring(3) -replace '\\', '/')
$clean = "rm -f $wslBase/Docker/run/dockerInference " +
         "$wslBase/Docker/run/userAnalyticsOtlpHttp.sock " +
         "$wslBase/Docker/run/dockerEthernetVfkit " +
         "$wslBase/docker-secrets-engine/engine.sock; echo cleaned"
foreach ($distro in @('Ubuntu', 'docker-desktop')) {
  $result = & wsl.exe -d $distro -- bash -lc $clean 2>&1
  if ($LASTEXITCODE -eq 0 -and ($result -join ' ') -match 'cleaned') { Write-Output "Cleared via the $distro distro."; break }
}

Start-Process -FilePath 'C:\Program Files\Docker\Docker\Docker Desktop.exe' -WindowStyle Hidden
$deadline = (Get-Date).AddSeconds($TimeoutSeconds)
while ((Get-Date) -lt $deadline) {
  Start-Sleep -Seconds 8
  $version = Get-EngineVersion
  if ($version) { Write-Output "Docker engine ready: $version"; exit 0 }
}

Write-Error "Docker engine did not become reachable within $TimeoutSeconds seconds. Check %LOCALAPPDATA%\Docker\log\host\com.docker.backend.exe.log for a new crash message."
