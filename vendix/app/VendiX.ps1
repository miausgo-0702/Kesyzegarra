# ============================================================
# VendiX - Lanzador (lo usan los iconos del Escritorio y del menu Inicio)
#   VendiX.ps1           abre VendiX (arranca el servidor si hace falta)
#   VendiX.ps1 -Online   ademas lo publica en internet (para el celular)
#   VendiX.ps1 -Stop     apaga el servidor y el acceso por internet
#   VendiX.ps1 -Background  al prender la PC: arranca sin abrir el navegador
# El servidor corre en segundo plano: no hay ventanas que se puedan cerrar por error.
# ============================================================
# -Silent: sin navegador ni ventanas; informa por la salida (para pruebas automaticas)
param([switch]$Online, [switch]$Stop, [switch]$Silent, [switch]$Background)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$dataDir = Join-Path $root 'datos'
$port = 8099
Add-Type -AssemblyName System.Windows.Forms

function Show-Msg([string]$text, [string]$icon = 'Information') {
  if ($Silent) { Write-Output "[$icon] $text"; return }
  [void][System.Windows.Forms.MessageBox]::Show($text, 'VendiX', 'OK', $icon)
}
function Open-Url([string]$url) {
  if ($Silent) { Write-Output "ABRIR: $url" } else { Start-Process $url }
}

# Evita que dos clics seguidos arranquen dos servidores a la vez
$mutex = New-Object System.Threading.Mutex($false, 'Local\VendiXLanzador')
if (-not $mutex.WaitOne(0)) { exit }

function Get-Key {
  $f = Join-Path $dataDir 'acceso.json'
  if (Test-Path $f) { try { return (Get-Content $f -Raw -Encoding UTF8 | ConvertFrom-Json).key } catch { } }
  return $null
}

function Test-Server {
  $key = Get-Key
  if (-not $key) { return $false }
  try { return (Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 "http://localhost:$port/api/ping?k=$key").StatusCode -eq 200 }
  catch { return $false }
}

function Get-ProcFromFile([string]$name) {
  $f = Join-Path $dataDir $name
  if (-not (Test-Path $f)) { return $null }
  $id = 0
  if ([int]::TryParse((Get-Content $f -Raw).Trim(), [ref]$id)) { return Get-Process -Id $id -ErrorAction SilentlyContinue }
  return $null
}

function Stop-VendiX {
  foreach ($n in 'tunel.pid', 'servidor.pid') {
    $p = Get-ProcFromFile $n
    if ($p) { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue }
  }
  # Por si quedo algun servidor de esta carpeta sin archivo de control
  $serve = Join-Path $root 'serve.ps1'
  Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -and $_.CommandLine.Contains($serve) } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  foreach ($n in 'tunel.pid', 'servidor.pid', 'tunel-url.txt') { Remove-Item (Join-Path $dataDir $n) -Force -ErrorAction SilentlyContinue }
}

# Cartelito mientras arranca, para que se note que VendiX se esta abriendo
$script:splash = $null
function Show-Splash([string]$text) {
  if ($Silent) { return }
  if (-not $script:splash) {
    Add-Type -AssemblyName System.Drawing
    $f = New-Object System.Windows.Forms.Form
    $f.FormBorderStyle = 'None'; $f.StartPosition = 'CenterScreen'; $f.Size = New-Object System.Drawing.Size(340, 90)
    $f.BackColor = [System.Drawing.Color]::FromArgb(17, 24, 39); $f.TopMost = $true; $f.ShowInTaskbar = $false
    $l = New-Object System.Windows.Forms.Label
    $l.Dock = 'Fill'; $l.TextAlign = 'MiddleCenter'; $l.ForeColor = [System.Drawing.Color]::White
    $l.Font = New-Object System.Drawing.Font('Segoe UI', 12, [System.Drawing.FontStyle]::Bold)
    $f.Controls.Add($l); $f.Show()
    $script:splash = @{ form = $f; label = $l }
  }
  $script:splash.label.Text = $text
  [System.Windows.Forms.Application]::DoEvents()
}
function Hide-Splash { if ($script:splash) { $script:splash.form.Close(); $script:splash = $null } }

function Start-Server {
  if (Test-Server) { return }
  Show-Splash 'Abriendo VendiX...'
  New-Item -ItemType Directory -Force -Path $dataDir | Out-Null

  # Puerto ocupado por otro programa
  $busy = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($busy) {
    $own = Get-ProcFromFile 'servidor.pid'
    if (-not $own -or $own.Id -ne $busy.OwningProcess) {
      $other = Get-Process -Id $busy.OwningProcess -ErrorAction SilentlyContinue
      $cmd = (Get-CimInstance Win32_Process -Filter "ProcessId=$($busy.OwningProcess)" -ErrorAction SilentlyContinue).CommandLine
      if ($cmd -and $cmd -match 'serve\.ps1') {
        # Es un VendiX viejo (otra carpeta o version anterior): se cierra para abrir este
        Stop-Process -Id $busy.OwningProcess -Force -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 1
      }
      else {
        throw "El puerto $port lo está usando otro programa ($(if ($other) { $other.ProcessName } else { 'desconocido' })).`n`nCerrá ese programa o reiniciá la PC y volvé a abrir VendiX."
      }
    }
  }

  $out = Join-Path $dataDir 'servidor.log'
  $err = Join-Path $dataDir 'servidor-error.log'
  $p = Start-Process powershell.exe -WindowStyle Hidden -PassThru -RedirectStandardOutput $out -RedirectStandardError $err `
    -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ('"' + (Join-Path $root 'serve.ps1') + '"'), '-Port', $port)
  $p.Id | Set-Content (Join-Path $dataDir 'servidor.pid') -Encoding ASCII

  for ($i = 0; $i -lt 40; $i++) {
    for ($j = 0; $j -lt 5; $j++) { Start-Sleep -Milliseconds 100; [System.Windows.Forms.Application]::DoEvents() }
    if ($p.HasExited) { break }
    if (Test-Server) { return }
  }
  $detail = ''
  if (Test-Path $err) { $detail = ((Get-Content $err -Tail 6) -join "`n").Trim() }
  if (-not $detail -and (Test-Path $out)) { $detail = ((Get-Content $out -Tail 4) -join "`n").Trim() }
  if (-not $p.HasExited) { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue }
  throw "No se pudo iniciar el servidor de VendiX.`n`n$detail`n`nDetalle completo en:`n$err"
}

# Instalaciones actualizadas con un .vxu: falta el permiso del firewall para el acceso seguro
# (puerto 8443, camara del celular). Se pide una sola vez; si se rechaza no se vuelve a preguntar.
function Grant-SecureNetwork {
  if ($Silent) { return }
  $hp = $port + 344
  $mark = Join-Path $dataDir 'permiso-https.txt'
  if ((Test-Path $mark) -or (Get-NetFirewallRule -DisplayName "VendiX $hp" -ErrorAction SilentlyContinue)) { return }
  # Solo tiene sentido si VendiX ya trabaja en red (el permiso principal se dio al instalar)
  if (-not (Get-NetFirewallRule -DisplayName "VendiX $port" -ErrorAction SilentlyContinue)) { return }
  Hide-Splash
  $r = [System.Windows.Forms.MessageBox]::Show("Para escanear códigos con la cámara del celular, VendiX necesita un permiso de Windows (una sola vez).`n`n¿Darlo ahora? Windows va a preguntar si permitís cambios: tocá «Sí».", 'VendiX', 'YesNo', 'Question')
  if ($r -eq 'Yes') {
    $ps = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
    $cmd = "New-NetFirewallRule -DisplayName 'VendiX $hp' -Direction Inbound -Protocol TCP -LocalPort $hp -Action Allow -Profile Any -RemoteAddress LocalSubnet | Out-Null"
    try { Start-Process $ps -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList @('-NoProfile', '-Command', $cmd) } catch { }
  }
  if (-not (Get-NetFirewallRule -DisplayName "VendiX $hp" -ErrorAction SilentlyContinue)) { 'omitido' | Set-Content $mark -Encoding ASCII }
}

# El acceso por internet lo mantiene el servidor (datos\online.json). Aca solo se activa
# y se espera a que el link este listo para mostrar el QR.
function Enable-Online {
  @{ enabled = $true } | ConvertTo-Json | Set-Content (Join-Path $dataDir 'online.json') -Encoding ASCII
}
function Wait-Online {
  $st = Join-Path $dataDir 'tunel-estado.txt'
  Show-Splash 'Conectando con internet...'
  for ($i = 0; $i -lt 150; $i++) {
    $s = if (Test-Path $st) { [string](Get-Content $st -Raw -ErrorAction SilentlyContinue) } else { '' }
    $s = $s.Trim()
    if ($s -eq 'listo') { return (Get-Content (Join-Path $dataDir 'tunel-url.txt') -Raw).Trim() }
    if ($s -eq 'preparando') { Show-Splash 'Preparando el link para el celular...' }
    for ($j = 0; $j -lt 6; $j++) { Start-Sleep -Milliseconds 100; [System.Windows.Forms.Application]::DoEvents() }
  }
  throw "No se pudo conectar con internet (Cloudflare).`n`nRevisá la conexión a internet de esta PC. VendiX lo sigue intentando solo: en unos minutos mirá Acceso móvil (QR)."
}

try {
  if ($Stop) {
    Stop-VendiX
    Show-Msg 'VendiX se apagó en esta PC. Para volver a usarlo, abrí el ícono VendiX.'
    exit
  }
  if ($Online) { Enable-Online }
  Start-Server
  if ($Background) { exit }   # al prender la PC: solo el servidor (y el acceso por internet si está activado)
  Grant-SecureNetwork
  $key = Get-Key
  if ($Online) {
    $pub = Wait-Online
    if ($Silent) { Write-Output "ONLINE: $pub" }
    # Se abre directamente la pantalla con el QR para el celular
    Open-Url "http://localhost:$port/?k=$key#movil/online"
  }
  else {
    Open-Url "http://localhost:$port/?k=$key"
  }
}
catch {
  Hide-Splash
  Show-Msg $_.Exception.Message 'Error'
}
finally {
  Hide-Splash
  $mutex.ReleaseMutex()
}
