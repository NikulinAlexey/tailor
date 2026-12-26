param(
  [ValidateSet('start', 'stop', 'status', 'setup')]
  [string]$Action = 'status'
)

$ErrorActionPreference = 'Stop'

$Port = if ($env:TAILOR_PG_PORT) { [int]$env:TAILOR_PG_PORT } else { 5432 }
$DbName = if ($env:TAILOR_DB_NAME) { $env:TAILOR_DB_NAME } else { 'tailor' }
$DbUser = if ($env:TAILOR_DB_USER) { $env:TAILOR_DB_USER } else { 'postgres' }
$DbPassword = if ($env:TAILOR_DB_PASSWORD) { $env:TAILOR_DB_PASSWORD } else { 'tailor_local_dev' }

$Bin = if ($env:TAILOR_PG_BIN) { $env:TAILOR_PG_BIN } else { Join-Path $env:LOCALAPPDATA 'surgeon-website\postgresql-16.16\pgsql\bin' }
$Data = if ($env:TAILOR_PG_DATA) { $env:TAILOR_PG_DATA } else { Join-Path $env:LOCALAPPDATA 'tailor\pgdata' }

function Get-ShortPath([string]$Path) {
  if (-not (Test-Path -LiteralPath $Path)) { return $Path }
  $fso = New-Object -ComObject Scripting.FileSystemObject
  return $fso.GetFolder($Path).ShortPath
}

if (-not (Test-Path -LiteralPath (Join-Path $Bin 'pg_ctl.exe'))) {
  Write-Error "pg_ctl.exe not found in '$Bin'. Set TAILOR_PG_BIN to your PostgreSQL bin directory."
}

$BinShort = Get-ShortPath $Bin
$PgCtl = Join-Path $BinShort 'pg_ctl.exe'
$Psql = Join-Path $BinShort 'psql.exe'
$Createdb = Join-Path $BinShort 'createdb.exe'
$Initdb = Join-Path $BinShort 'initdb.exe'

function Test-PortListening {
  $conn = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
  return [bool]$conn
}

function Invoke-Start {
  if (-not (Test-Path -LiteralPath $Data)) {
    Write-Error "PostgreSQL cluster not found at '$Data'. Run 'npm run db:setup' first."
  }
  if (Test-PortListening) {
    Write-Output "PostgreSQL is already running on 127.0.0.1:$Port"
    return
  }
  $dataShort = Get-ShortPath $Data
  $rootDir = Split-Path -Parent $Data
  if (-not (Test-Path -LiteralPath $rootDir)) { New-Item -ItemType Directory -Force -Path $rootDir | Out-Null }
  $log = Join-Path (Get-ShortPath $rootDir) 'postgres.log'
  # Важно: без -Wait, иначе PowerShell ждёт и сам сервер postgres (дочерний процесс pg_ctl).
  # Запускаем pg_ctl скрыто и ждём готовности по порту.
  $args = @('start', '-D', "`"$dataShort`"", '-l', "`"$log`"", '-o', "`"-p $Port`"", '-w')
  Start-Process -FilePath $PgCtl -ArgumentList $args -WindowStyle Hidden | Out-Null
  $deadline = (Get-Date).AddSeconds(25)
  while (-not (Test-PortListening) -and (Get-Date) -lt $deadline) {
    Start-Sleep -Milliseconds 300
  }
  if (-not (Test-PortListening)) {
    Write-Output "PostgreSQL did not start on port $Port. Last log lines:"
    if (Test-Path -LiteralPath $log) { Get-Content -LiteralPath $log -Tail 15 }
    exit 1
  }
  Write-Output "PostgreSQL started: 127.0.0.1:$Port (data: $Data)"
}

function Invoke-Stop {
  if (-not (Test-Path -LiteralPath $Data)) {
    Write-Output "Cluster not found at '$Data' - nothing to stop."
    return
  }
  $dataShort = Get-ShortPath $Data
  & $PgCtl stop -D $dataShort -m fast -w 2>&1 | Out-Null
  if ($LASTEXITCODE -ne 0) { Write-Output 'pg_ctl stop failed'; exit 1 }
  Write-Output 'PostgreSQL stopped.'
}

function Invoke-Status {
  if (-not (Test-Path -LiteralPath $Data)) {
    Write-Output "Cluster not found at '$Data'. Run 'npm run db:setup'."
    exit 1
  }
  $dataShort = Get-ShortPath $Data
  $out = & $PgCtl status -D $dataShort 2>&1
  Write-Output ($out -join "`n")
  if (Test-PortListening) { Write-Output "Listening on 127.0.0.1:$Port" } else { Write-Output "Port $Port is NOT listening" }
}

function Invoke-Setup {
  $rootDir = Split-Path -Parent $Data
  if (-not (Test-Path -LiteralPath $rootDir)) { New-Item -ItemType Directory -Force -Path $rootDir | Out-Null }
  if (-not (Test-Path -LiteralPath $Data)) {
    $rootShort = Get-ShortPath $rootDir
    $dataShort = Join-Path $rootShort 'pgdata'
    $pwFile = Join-Path (Get-ShortPath $env:TEMP) 'tailor_pg_pw.txt'
    [System.IO.File]::WriteAllText($pwFile, $DbPassword)
    try {
      & $Initdb -D $dataShort -U $DbUser --pwfile=$pwFile -A scram-sha-256 -E UTF8 --locale=C 2>&1 | Out-Null
      if ($LASTEXITCODE -ne 0) { Write-Error 'initdb failed' }
    }
    finally {
      Remove-Item -LiteralPath $pwFile -Force -ErrorAction SilentlyContinue
    }
    Write-Output "Cluster initialized at $Data"
  }
  else {
    Write-Output "Cluster already exists at $Data"
  }

  Invoke-Start

  $env:PGPASSWORD = $DbPassword
  $exists = & $Psql -h 127.0.0.1 -p $Port -U $DbUser -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$DbName'" 2>&1
  if ($LASTEXITCODE -ne 0) { Write-Error "Cannot connect to PostgreSQL: $exists" }
  if (($exists | Out-String).Trim() -ne '1') {
    & $Createdb -h 127.0.0.1 -p $Port -U $DbUser $DbName 2>&1 | Out-Null
    if ($LASTEXITCODE -ne 0) { Write-Error 'createdb failed' }
    Write-Output "Database '$DbName' created."
  }
  else {
    Write-Output "Database '$DbName' already exists."
  }
}

switch ($Action) {
  'start' { Invoke-Start }
  'stop' { Invoke-Stop }
  'status' { Invoke-Status }
  'setup' { Invoke-Setup }
}
