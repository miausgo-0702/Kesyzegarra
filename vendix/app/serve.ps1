# ============================================================
# VendiX - Servidor de red / internet con datos compartidos
# Ejecutar como Administrador para exponer en la red local
# ============================================================
param([int]$Port = 8099, [switch]$NoAuth)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$dataDir = Join-Path $root 'datos'
$dataFile = Join-Path $dataDir 'kiosco-compartido.json'
$keyFile = Join-Path $dataDir 'acceso.json'
$sessFile = Join-Path $dataDir 'sesiones.json'
New-Item -ItemType Directory -Force -Path $dataDir | Out-Null

# Hash que calcula el navegador (U.hash) para el PIN inicial '1234' del usuario maestro
$DEFAULT_MASTER_PREHASH = '998a36e8f8e641d5'
$KDF_ITER = 60000

# --- Clave de acceso (se crea una vez y se conserva) ---
$script:accessKey = ''
if (Test-Path $keyFile) {
  try { $script:accessKey = (Get-Content $keyFile -Raw -Encoding UTF8 | ConvertFrom-Json).key } catch { }
}
if (-not $script:accessKey) {
  $script:accessKey = [guid]::NewGuid().ToString('N').Substring(0, 10)
  @{ key = $script:accessKey; created = (Get-Date).ToString('o') } | ConvertTo-Json | Set-Content $keyFile -Encoding UTF8
}

# --- Link permanente para el celular (2.8.0) ---
# Cuando cambia el link de internet, el servidor lo publica cifrado con la clave de acceso en un
# canal privado de ntfy.sh. El celular que ya entro una vez lo lee y se reconecta solo (sw.js).
$relayFile = Join-Path $dataDir 'reconexion.json'
$script:relayTopic = ''
if (Test-Path $relayFile) {
  try { $script:relayTopic = [string](Get-Content $relayFile -Raw -Encoding UTF8 | ConvertFrom-Json).topic } catch { }
}
if (-not $script:relayTopic) {
  $script:relayTopic = 'vendix-' + [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N').Substring(0, 8)
  try { @{ topic = $script:relayTopic; created = (Get-Date).ToString('o') } | ConvertTo-Json | Set-Content $relayFile -Encoding UTF8 } catch { }
}

# --- Permiso de red y firewall ---
# Los configura el instalador una sola vez (con permiso de administrador); despues VendiX
# abre sin pedir permisos. Si el servidor se ejecuta como administrador, los crea aca.
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if ($isAdmin) {
  try {
    $acl = (netsh http show urlacl url=http://+:$Port/ 2>$null) -join ' '
    if ($acl -notmatch [regex]::Escape("+:$Port/")) { netsh http add urlacl url=http://+:$Port/ sddl='D:(A;;GX;;;WD)' 2>$null | Out-Null }
  } catch { }
  try {
    if (-not (Get-NetFirewallRule -DisplayName "VendiX $Port" -ErrorAction SilentlyContinue)) {
      New-NetFirewallRule -DisplayName "VendiX $Port" -Direction Inbound -Protocol TCP -LocalPort $Port -Action Allow -Profile Any -RemoteAddress LocalSubnet -ErrorAction SilentlyContinue | Out-Null
    }
  } catch { }
}

# --- Direcciones IP para acceder desde otras PCs ---
function Get-LanIps {
  return @(Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object { $_.IPAddress -ne '127.0.0.1' -and $_.PrefixOrigin -ne 'WellKnown' -and $_.InterfaceAlias -notmatch 'vEthernet|VirtualBox|VMware|WSL|Loopback' } |
    Select-Object -ExpandProperty IPAddress -Unique)
}
$ips = Get-LanIps

$accessText = @"
VendiX - ACCESO
===================

En esta PC (servidor):
  http://localhost:$Port/?k=$($script:accessKey)

Terminal de venta (solo venta, pantalla completa):
  http://localhost:$Port/?k=$($script:accessKey)&terminal=1

Desde otras PCs de la misma red:
$($ips | ForEach-Object { "  http://${_}:$Port/?k=$($script:accessKey)" })
$($ips | ForEach-Object { "  http://${_}:$Port/?k=$($script:accessKey)&terminal=1" })

CLAVE DE ACCESO: $($script:accessKey)
(guardada en datos\acceso.json - no la compartas)

El servidor debe seguir ejecutandose en la PC principal.
Los datos estan compartidos: todas las PCs ven la misma informacion.
"@
$accessText | Out-File -FilePath (Join-Path $root 'ACCESO_RED.txt') -Encoding UTF8

Write-Output "==================================================="
Write-Output "  VendiX - Servidor iniciado"
Write-Output "==================================================="
Write-Output "  Local:  http://localhost:$Port/?k=$($script:accessKey)"
foreach ($ip in $ips) { Write-Output "  Red:    http://${ip}:$Port/?k=$($script:accessKey)" }
Write-Output "  CLAVE:  $($script:accessKey)"
Write-Output "  Datos:  $dataFile"
Write-Output "  Cortar: Ctrl + C o cerrar esta ventana"
Write-Output "==================================================="

# --- Utilidades ---
function Set-Prop($obj, [string]$name, $value) {
  if ($obj.PSObject.Properties[$name]) { $obj.$name = $value }
  else { $obj | Add-Member -NotePropertyName $name -NotePropertyValue $value }
}

function Remove-Prop($obj, [string]$name) {
  if ($obj -and $obj.PSObject.Properties[$name]) { $obj.PSObject.Properties.Remove($name) }
}

function ConvertTo-Hex([byte[]]$bytes) { ($bytes | ForEach-Object { $_.ToString('x2') }) -join '' }

function ConvertFrom-Hex([string]$hex) {
  $out = New-Object byte[] ($hex.Length / 2)
  for ($i = 0; $i -lt $out.Length; $i++) { $out[$i] = [Convert]::ToByte($hex.Substring($i * 2, 2), 16) }
  return , $out
}

function New-RandomHex([int]$len) {
  $b = New-Object byte[] $len
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  try { $rng.GetBytes($b) } finally { $rng.Dispose() }
  return ConvertTo-Hex $b
}

# --- PIN: PBKDF2-SHA256 con sal propia por usuario ---
function Get-Kdf([string]$algo, [string]$secret, [byte[]]$salt, [int]$iter) {
  if ($algo -eq 'pbkdf2-sha1') { $kdf = New-Object System.Security.Cryptography.Rfc2898DeriveBytes($secret, $salt, $iter) }
  else { $kdf = New-Object System.Security.Cryptography.Rfc2898DeriveBytes($secret, $salt, $iter, [System.Security.Cryptography.HashAlgorithmName]::SHA256) }
  try { return , $kdf.GetBytes(32) } finally { $kdf.Dispose() }
}

function New-PinKdf([string]$prehash) {
  $salt = ConvertFrom-Hex (New-RandomHex 16)
  # SHA-256 requiere .NET 4.7.2; en Windows viejos se usa SHA-1
  $algo = 'pbkdf2-sha256'
  try { $hash = Get-Kdf $algo $prehash $salt $KDF_ITER }
  catch { $algo = 'pbkdf2-sha1'; $hash = Get-Kdf $algo $prehash $salt $KDF_ITER }
  return "$algo`$$KDF_ITER`$$(ConvertTo-Hex $salt)`$$(ConvertTo-Hex $hash)"
}

function Test-PinKdf([string]$prehash, [string]$stored) {
  if (-not $prehash -or -not $stored) { return $false }
  $parts = $stored.Split('$')
  if ($parts.Count -ne 4) { return $false }
  $calc = Get-Kdf $parts[0] $prehash (ConvertFrom-Hex $parts[2]) ([int]$parts[1])
  $want = ConvertFrom-Hex $parts[3]
  if ($calc.Length -ne $want.Length) { return $false }
  $diff = 0
  for ($i = 0; $i -lt $calc.Length; $i++) { $diff = $diff -bor ($calc[$i] -bxor $want[$i]) }
  return $diff -eq 0
}

# --- Usuarios y permisos ---
function Get-Master($users) {
  $m = @($users) | Where-Object { $_ -and $_.master -eq $true } | Select-Object -First 1
  if (-not $m) { $m = @($users) | Where-Object { $_ -and $_.role -eq 'admin' -and $_.username -eq 'admin' } | Select-Object -First 1 }
  return $m
}

function Test-IsAdmin($u) { return [bool]($u -and ($u.master -eq $true -or @($u.permissions) -contains '*')) }

function Test-Perm($u, [string]$perm) { return [bool]((Test-IsAdmin $u) -or ($u -and @($u.permissions) -contains $perm)) }

# Garantiza el usuario maestro y que ningun PIN quede en texto plano ni con hash debil
function Repair-Users($state) {
  $changed = $false
  $users = @()
  if ($state.PSObject.Properties['users'] -and $state.users) { $users = @($state.users | Where-Object { $_ }) }
  $m = Get-Master $users
  if (-not $m) {
    $m = [pscustomobject]@{ id = 'usr_master'; name = 'Administrador'; username = 'admin'; role = 'admin'; master = $true; active = $true; permissions = @('*'); createdAt = (Get-Date).ToUniversalTime().ToString('o') }
    $users = @($m) + $users
    $changed = $true
  }
  if ($m.master -ne $true) { Set-Prop $m 'master' $true; $changed = $true }
  if ($m.active -eq $false) { Set-Prop $m 'active' $true; $changed = $true }
  if (-not $m.username) { Set-Prop $m 'username' 'admin'; $changed = $true }
  if (@($m.permissions) -notcontains '*') { Set-Prop $m 'permissions' @('*'); $changed = $true }
  foreach ($u in $users) {
    if ($u.PSObject.Properties['pinHash']) {
      if ($u.pinHash) { Set-Prop $u 'pinKdf' (New-PinKdf ([string]$u.pinHash)) }
      Remove-Prop $u 'pinHash'; $changed = $true
    }
    if ($u.PSObject.Properties['pin']) {
      if (-not $u.pinKdf -and [string]$u.pin -eq '1234' -and [object]::ReferenceEquals($u, $m)) { Set-Prop $u 'pinKdf' (New-PinKdf $DEFAULT_MASTER_PREHASH) }
      Remove-Prop $u 'pin'; $changed = $true
    }
  }
  if (-not $m.pinKdf) { Set-Prop $m 'pinKdf' (New-PinKdf $DEFAULT_MASTER_PREHASH); $changed = $true }
  Set-Prop $state 'users' ([object[]]$users)
  return $changed
}

# Lo que ve cada usuario: nunca hashes de PIN; la API key de IA solo con permiso de configuracion
function Get-PublicState($state, $me) {
  foreach ($u in @($state.users)) {
    if ($u) { foreach ($p in 'pinKdf', 'pinHash', 'pin') { Remove-Prop $u $p } }
  }
  if (-not (Test-Perm $me 'action:settings') -and $state.meta -and $state.meta.ai -and $state.meta.ai.PSObject.Properties['apiKey']) {
    $state.meta.ai.apiKey = ''
  }
  return $state
}

# --- Sesiones de usuario (sobreviven a reinicios del servidor) ---
$script:sessions = @{}
if (Test-Path $sessFile) {
  try {
    $raw = Get-Content $sessFile -Raw -Encoding UTF8 | ConvertFrom-Json
    foreach ($p in $raw.PSObject.Properties) { $script:sessions[$p.Name] = @{ userId = $p.Value.userId; exp = [long]$p.Value.exp } }
  } catch { }
}
$script:fails = @{}

function Save-Sessions {
  $now = (Get-Date).Ticks
  foreach ($t in @($script:sessions.Keys)) { if ($script:sessions[$t].exp -lt $now) { $script:sessions.Remove($t) } }
  $script:sessions | ConvertTo-Json -Depth 4 | Set-Content $sessFile -Encoding UTF8
}

function Get-Cookie($ctx, [string]$name) {
  $ck = $ctx.Request.Headers['Cookie']
  if ($ck -and $ck -match "(?:^|;\s*)$name=([^;]+)") { return $Matches[1] }
  return $null
}

function Get-SessionToken($ctx) {
  $t = Get-Cookie $ctx 'vendix_sess'
  # El celular que trabajo sin conexion se pone al dia desde otro link: manda la sesion por encabezado
  if (-not $t) { $t = [string]$ctx.Request.Headers['X-Vendix-Session'] }
  if ($t -and $script:sessions.ContainsKey($t) -and $script:sessions[$t].exp -gt (Get-Date).Ticks) { return $t }
  return $null
}

function Get-Me($ctx, $state) {
  $t = Get-SessionToken $ctx
  if (-not $t -or -not $state) { return $null }
  $uid = $script:sessions[$t].userId
  $u = @($state.users) | Where-Object { $_ -and $_.id -eq $uid } | Select-Object -First 1
  if (-not $u -or $u.active -eq $false) { return $null }
  return $u
}

function Test-Access($ctx) {
  if ($NoAuth) { return $true }
  $key = $script:accessKey
  if ($ctx.Request.QueryString['k'] -eq $key) {
    try { $ctx.Response.AddHeader('Set-Cookie', "kiosco_key=$key; Path=/; SameSite=Lax; HttpOnly") } catch { }
    return $true
  }
  if ([string]$ctx.Request.Headers['X-Vendix-Key'] -eq $key) { return $true }
  return (Get-Cookie $ctx 'kiosco_key') -eq $key
}

function Send-Denied($ctx) {
  $html = @'
<!doctype html><html><head><meta charset="utf-8"><title>VendiX - Acceso</title></head>
<body style="font-family:system-ui,sans-serif;padding:40px;max-width:440px;margin:auto;color:#0f172a">
<h2>VendiX - Acceso privado</h2><p>Ingrese la clave de acceso que le entregaron:</p>
<input id="k" style="padding:11px;width:100%;box-sizing:border-box;border:1px solid #cbd5e1;border-radius:8px" placeholder="Clave de acceso" autofocus>
<button style="margin-top:10px;padding:11px 18px;background:#2563eb;color:#fff;border:0;border-radius:8px;cursor:pointer" onclick="location.href='/?k='+encodeURIComponent(document.getElementById('k').value)">Entrar</button>
<p style="color:#64748b;font-size:12px;margin-top:18px">Si no tiene la clave, solicitela al administrador del sistema.</p>
</body></html>
'@
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($html)
  $ctx.Response.StatusCode = 403
  $ctx.Response.ContentType = 'text/html; charset=utf-8'
  $ctx.Response.ContentLength64 = $bytes.Length
  $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
}

function Send-Json($ctx, $obj, [int]$code = 200) {
  $json = $obj | ConvertTo-Json -Depth 60 -Compress
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
  $ctx.Response.StatusCode = $code
  $ctx.Response.ContentType = 'application/json; charset=utf-8'
  $ctx.Response.AddHeader('Cache-Control', 'no-store')
  $ctx.Response.ContentLength64 = $bytes.Length
  $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
}

function Read-Body($ctx) {
  if (-not $ctx.Request.HasEntityBody) { return '' }   # tambien acepta cuerpos enviados por partes
  $reader = New-Object System.IO.StreamReader($ctx.Request.InputStream, [System.Text.Encoding]::UTF8)
  return $reader.ReadToEnd()
}

# --- Datos a prueba de cortes de luz (2.9.0) ---
# Se escribe primero un archivo temporal (forzado al disco), despues se reemplaza el archivo de datos
# dejando la version anterior como copia (.bak). Si al volver la luz el archivo quedo danado o vacio,
# se usa la copia: nunca se arranca con los datos en blanco.
$tmpFile = Join-Path $dataDir 'kiosco-tmp.json'
$bakFile = Join-Path $dataDir 'kiosco-compartido.bak.json'
$autoDir = Join-Path $dataDir 'respaldos-auto'

function Read-Disk {
  foreach ($f in @($dataFile, $tmpFile, $bakFile)) {
    if (-not (Test-Path $f)) { continue }
    try {
      $disk = Get-Content $f -Raw -Encoding UTF8 | ConvertFrom-Json
      if (-not $disk -or -not $disk.state) { continue }
      $script:rev = [int]$disk.rev
      return $disk
    } catch { }
  }
  return $null
}

function Save-State($stateObj) {
  $payload = [ordered]@{ rev = $script:rev; updatedAt = (Get-Date).ToString('o'); state = $stateObj }
  $json = $payload | ConvertTo-Json -Depth 60
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
  $fs = New-Object System.IO.FileStream($tmpFile, [System.IO.FileMode]::Create, [System.IO.FileAccess]::Write, [System.IO.FileShare]::None)
  try { $fs.Write($bytes, 0, $bytes.Length); $fs.Flush($true) } finally { $fs.Close() }
  $done = $false
  if (Test-Path $dataFile) {
    try { [System.IO.File]::Replace($tmpFile, $dataFile, $bakFile); $done = $true } catch { }
  }
  if (-not $done) { Move-Item -Path $tmpFile -Destination $dataFile -Force }
  # Una copia por dia (se guardan las ultimas 14) en datos\respaldos-auto
  try {
    $day = Join-Path $autoDir ('kiosco-' + (Get-Date).ToString('yyyy-MM-dd') + '.json')
    if (-not (Test-Path $day)) {
      New-Item -ItemType Directory -Force -Path $autoDir | Out-Null
      Copy-Item -Path $dataFile -Destination $day -Force
      Get-ChildItem $autoDir -Filter 'kiosco-*.json' | Sort-Object Name -Descending | Select-Object -Skip 14 | Remove-Item -Force -ErrorAction SilentlyContinue
    }
  } catch { }
}

# --- Camaras de seguridad ---
# La configuracion (con usuario y clave de cada camara) queda solo en el servidor;
# los navegadores reciben capturas JPEG a traves de /api/cam/<id>.
# Las capturas las toma un proceso aparte: una camara lenta o apagada nunca frena las ventas.
$camFile = Join-Path $dataDir 'camaras.json'

function Get-Cams {
  if (Test-Path $camFile) {
    try { return @((Get-Content $camFile -Raw -Encoding UTF8 | ConvertFrom-Json) | Where-Object { $_ }) } catch { }
  }
  return @()
}

$camFunctions = @'
function Find-JpegMarker([byte[]]$d, [byte]$second, [int]$from) {
  $i = $from
  while ($i -ge 0 -and $i -lt $d.Length - 1) {
    $i = [Array]::IndexOf($d, [byte]0xFF, $i)
    if ($i -lt 0 -or $i -ge $d.Length - 1) { return -1 }
    if ($d[$i + 1] -eq $second) { return $i }
    $i++
  }
  return -1
}

# Devuelve un cuadro JPEG: sirve para URLs de captura (snapshot) y para transmisiones MJPEG
function Get-CamFrame($cam) {
  $uri = [Uri]([string]$cam.url)
  if ($uri.Scheme -ne 'http' -and $uri.Scheme -ne 'https') { throw 'scheme' }
  $user = [string]$cam.user; $pass = [string]$cam.pass
  if ($uri.UserInfo -and -not $user) {
    $parts = $uri.UserInfo.Split(':', 2)
    $user = [Uri]::UnescapeDataString($parts[0])
    if ($parts.Count -gt 1) { $pass = [Uri]::UnescapeDataString($parts[1]) }
  }
  $req = [System.Net.HttpWebRequest]::Create($uri)
  $req.Timeout = 4000; $req.ReadWriteTimeout = 4000; $req.UserAgent = 'VendiX'
  if ($user) { $req.Credentials = New-Object System.Net.NetworkCredential($user, $pass) }  # Basic y Digest
  $resp = $null
  try {
    $resp = $req.GetResponse()
    $s = $resp.GetResponseStream()
    $ms = New-Object System.IO.MemoryStream
    $buf = New-Object byte[] 16384
    $max = 6MB
    $bytes = $null
    if ($resp.ContentType -like 'multipart/*') {
      $start = -1
      while (-not $bytes) {
        $n = $s.Read($buf, 0, $buf.Length)
        if ($n -le 0) { throw 'cut' }
        $ms.Write($buf, 0, $n)
        if ($ms.Length -gt $max) { throw 'toobig' }
        $d = $ms.ToArray()
        if ($start -lt 0) { $start = Find-JpegMarker $d 0xD8 0 }
        if ($start -ge 0) {
          $end = Find-JpegMarker $d 0xD9 ($start + 2)
          if ($end -ge 0) {
            $bytes = New-Object byte[] ($end + 2 - $start)
            [Array]::Copy($d, $start, $bytes, 0, $bytes.Length)
          }
        }
      }
    }
    else {
      while (($n = $s.Read($buf, 0, $buf.Length)) -gt 0) {
        $ms.Write($buf, 0, $n)
        if ($ms.Length -gt $max) { throw 'toobig' }
      }
      $bytes = $ms.ToArray()
    }
    if ($bytes.Length -lt 4 -or $bytes[0] -ne 0xFF -or $bytes[1] -ne 0xD8) { throw 'notjpeg' }
    return , $bytes
  }
  finally { if ($resp) { $resp.Close() } }
}

# Codigo de error que el navegador traduce a un mensaje
function Get-CamError($ex) {
  $e = $ex
  while ($e -and -not ($e -is [System.Net.WebException]) -and $e.InnerException) { $e = $e.InnerException }
  if ($e -is [System.Net.WebException]) {
    if ($e.Response) {
      $code = [int]$e.Response.StatusCode
      if ($code -eq 401) { return 'auth' }
      return "http:$code"
    }
    if ($e.Status -eq [System.Net.WebExceptionStatus]::Timeout) { return 'timeout' }
    return 'connect'
  }
  $m = [string]$ex.Message
  if ($m -in 'scheme', 'cut', 'toobig', 'notjpeg') { return $m }
  if ($ex -is [System.UriFormatException] -or $m -match 'URI') { return 'scheme' }
  return 'connect'
}
'@
. ([scriptblock]::Create($camFunctions))

# Estado compartido con el capturador: 'cams' (configuracion), 'want:<id>' (ultima vez que
# alguien la pidio) e 'img:<id>' (ultimo cuadro o error)
$script:camShared = [hashtable]::Synchronized(@{})
$script:camShared['cams'] = @(Get-Cams)

$camWorker = $camFunctions + @'

$fail = @{}
while ($true) {
  $now = [DateTime]::UtcNow.Ticks
  foreach ($cam in @($shared['cams'])) {
    if (-not $cam -or -not $cam.id) { continue }
    $w = $shared['want:' + $cam.id]
    if (-not $w -or ($now - $w) -gt 150000000) { continue }   # nadie la mira hace 15 s
    $e = $shared['img:' + $cam.id]
    $n = [int]$fail[$cam.id]
    # 0,7 s entre cuadros; si falla, reintenta a los 3, 6, 12, 24 y luego cada 30 s
    $gap = if ($n -gt 0) { [Math]::Min(30, 3 * [Math]::Pow(2, $n - 1)) * 10000000 } else { 7000000 }
    if ($e -and ($now - $e.tried) -lt $gap) { continue }
    try {
      $b = Get-CamFrame $cam
      $t = [DateTime]::UtcNow.Ticks
      $shared['img:' + $cam.id] = @{ bytes = $b; at = $t; err = $null; tried = $t }
      $fail[$cam.id] = 0
    }
    catch {
      $fail[$cam.id] = $n + 1
      $shared['img:' + $cam.id] = @{ bytes = $(if ($e) { $e.bytes } else { $null }); at = $(if ($e) { $e.at } else { 0 }); err = (Get-CamError $_.Exception); tried = [DateTime]::UtcNow.Ticks }
    }
  }
  Start-Sleep -Milliseconds 150
}
'@
$camRunspace = [runspacefactory]::CreateRunspace()
$camRunspace.Open()
$camRunspace.SessionStateProxy.SetVariable('shared', $script:camShared)
$camPs = [powershell]::Create()
$camPs.Runspace = $camRunspace
[void]$camPs.AddScript($camWorker)
[void]$camPs.BeginInvoke()

function Save-Cams($cams) {
  ConvertTo-Json -InputObject @($cams) -Depth 5 | Set-Content $camFile -Encoding UTF8
  foreach ($k in @($script:camShared.Keys)) { if ($k -like 'img:*') { $script:camShared.Remove($k) } }
  $script:camShared['cams'] = @(Get-Cams)
}

function Send-Bytes($ctx, [byte[]]$bytes, [string]$type) {
  $ctx.Response.StatusCode = 200
  $ctx.Response.ContentType = $type
  $ctx.Response.AddHeader('Cache-Control', 'no-store')
  $ctx.Response.ContentLength64 = $bytes.Length
  $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
}

# --- Acceso https en la red del local (puerto 8443) ---
# Los navegadores de los celulares solo permiten la camara en vivo (para escanear codigos)
# en conexiones seguras. VendiX genera su propio certificado y atiende https en el puerto 8443:
# recibe la conexion cifrada y pasa cada pedido al servidor normal (corrigiendo la cabecera Host).
# Es un certificado propio: la primera vez el celular avisa y hay que tocar "Continuar".
$HttpsPort = $Port + 344
$script:httpsState = [hashtable]::Synchronized(@{ ok = $false; error = '' })
# Autoridad propia de VendiX (2.9.1): el celular la instala una vez (vendix-ca.crt) y desde ahi el link
# seguro del Wi-Fi es de confianza: sin aviso, y el celular puede guardar el programa para usarlo sin
# internet y sin la PC. El certificado del servidor se rehace solo si cambia la direccion de la PC.
$caPfx = Join-Path $dataDir 'https-ca.pfx'; $caKey = Join-Path $dataDir 'https-ca.key'; $caCrt = Join-Path $dataDir 'vendix-ca.crt'

function Get-HttpsCert {
  $pfx = Join-Path $dataDir 'https.pfx'; $keyF = Join-Path $dataDir 'https.key'; $sanF = Join-Path $dataDir 'https-red.txt'
  $san = @('DNS=localhost', "DNS=$env:COMPUTERNAME", "DNS=$($env:COMPUTERNAME).local", 'IPAddress=127.0.0.1') + @($ips | ForEach-Object { "IPAddress=$_" })
  $sanTxt = ($san -join '&')
  try {
    if (-not (Test-Path $caPfx) -or -not (Test-Path $caKey) -or -not (Test-Path $caCrt)) {
      $cp = New-RandomHex 16
      $ca = New-SelfSignedCertificate -CertStoreLocation 'Cert:\CurrentUser\My' -Subject "CN=VendiX red local ($env:COMPUTERNAME)" -FriendlyName 'VendiX - autoridad de la red local' `
        -Type Custom -KeySpec Signature -KeyUsageProperty Sign -KeyAlgorithm RSA -KeyLength 2048 -HashAlgorithm SHA256 -KeyUsage CertSign, CRLSign, DigitalSignature -KeyExportPolicy Exportable `
        -TextExtension @('2.5.29.19={critical}{text}ca=1&pathlength=0') -NotAfter (Get-Date).AddYears(20)
      Export-PfxCertificate -Cert $ca -FilePath $caPfx -Password (ConvertTo-SecureString $cp -AsPlainText -Force) | Out-Null
      Export-Certificate -Cert $ca -FilePath $caCrt -Type CERT | Out-Null
      Remove-Item ("Cert:\CurrentUser\My\" + $ca.Thumbprint) -Force -ErrorAction SilentlyContinue
      $cp | Set-Content $caKey -Encoding ASCII
      Remove-Item $pfx, $keyF, $sanF -Force -ErrorAction SilentlyContinue   # el anterior se rehace firmado por la autoridad
    }
  }
  catch { }
  $redo = -not (Test-Path $pfx) -or -not (Test-Path $keyF) -or -not (Test-Path $sanF)
  if (-not $redo) {
    try {
      if ((Get-Content $sanF -Raw).Trim() -ne $sanTxt) { $redo = $true }
      $old = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2($pfx, (Get-Content $keyF -Raw).Trim())
      if ($old.NotAfter -lt (Get-Date).AddDays(30)) { $redo = $true }
    }
    catch { $redo = $true }
  }
  if ($redo) {
    $pass = New-RandomHex 16
    $signer = $null
    if ((Test-Path $caPfx) -and (Test-Path $caKey)) {
      try {
        $cp = (Get-Content $caKey -Raw).Trim()
        $signer = Import-PfxCertificate -FilePath $caPfx -CertStoreLocation 'Cert:\CurrentUser\My' -Password (ConvertTo-SecureString $cp -AsPlainText -Force) -Exportable
      }
      catch { $signer = $null }
    }
    # Hasta 800 dias: los celulares no aceptan certificados mas largos de una autoridad instalada a mano
    $opt = @{
      CertStoreLocation = 'Cert:\CurrentUser\My'; Subject = 'CN=VendiX (red local)'; FriendlyName = 'VendiX - red local'
      TextExtension = @(('2.5.29.17={text}' + $sanTxt), '2.5.29.37={text}1.3.6.1.5.5.7.3.1')
      KeyAlgorithm = 'RSA'; KeyLength = 2048; HashAlgorithm = 'SHA256'; KeyUsage = @('DigitalSignature', 'KeyEncipherment')
      KeyExportPolicy = 'Exportable'; NotAfter = (Get-Date).AddDays(800)
    }
    if ($signer) { $opt.Signer = $signer }
    try { $c = New-SelfSignedCertificate @opt }
    catch {
      # Si no se pudo firmar con la autoridad, el de siempre (el celular avisa la primera vez)
      if (-not $signer) { throw }
      $opt.Remove('Signer'); $c = New-SelfSignedCertificate @opt
    }
    Export-PfxCertificate -Cert $c -FilePath $pfx -Password (ConvertTo-SecureString $pass -AsPlainText -Force) | Out-Null
    Remove-Item ("Cert:\CurrentUser\My\" + $c.Thumbprint) -Force -ErrorAction SilentlyContinue
    if ($signer) { Remove-Item ("Cert:\CurrentUser\My\" + $signer.Thumbprint) -Force -ErrorAction SilentlyContinue }
    $pass | Set-Content $keyF -Encoding ASCII
    $sanTxt | Set-Content $sanF -Encoding ASCII
  }
  $pass = (Get-Content $keyF -Raw).Trim()
  return New-Object System.Security.Cryptography.X509Certificates.X509Certificate2($pfx, $pass, [System.Security.Cryptography.X509Certificates.X509KeyStorageFlags]::UserKeySet)
}

# Atiende una conexion https: TLS con el celular y pedidos reenviados al servidor local
$httpsHandler = @'
param($client, $cert, $backPort, $state)
$ssl = $null; $back = $null
try {
  $client.NoDelay = $true
  $ip = $client.Client.RemoteEndPoint.Address.ToString()
  $ssl = New-Object System.Net.Security.SslStream($client.GetStream(), $false)
  $ssl.ReadTimeout = 15000; $ssl.WriteTimeout = 30000
  $ssl.AuthenticateAsServer($cert, $false, [System.Security.Authentication.SslProtocols]::Tls12, $false)
  $ssl.ReadTimeout = 100000   # se cierra antes que el servidor, para no reenviar a una conexion vencida
  $latin = [System.Text.Encoding]::GetEncoding(28591)
  $buf = New-Object byte[] 65536
  $bs = $null; $down = $null
  while ($true) {
    # Cabecera del pedido
    $sb = New-Object System.Text.StringBuilder
    while ($true) {
      $b = $ssl.ReadByte()
      if ($b -lt 0) { return }
      [void]$sb.Append([char]$b)
      if ($sb.Length -ge 4 -and $sb[$sb.Length - 1] -eq "`n" -and $sb.ToString($sb.Length - 4, 4) -eq "`r`n`r`n") { break }
      if ($sb.Length -gt 65536) { return }
    }
    $len = 0; $chunked = $false
    $out = New-Object System.Text.StringBuilder
    foreach ($line in ($sb.ToString() -split "`r`n")) {
      if ($line -eq '') { continue }
      if ($line -match '^(?i)host:') { $line = "Host: localhost:$backPort" }
      elseif ($line -match '^(?i)x-forwarded-for:') { continue }
      elseif ($line -match '^(?i)content-length:\s*(\d+)') { $len = [long]$Matches[1] }
      elseif ($line -match '^(?i)transfer-encoding:.*chunked') { $chunked = $true }
      [void]$out.Append($line).Append("`r`n")
    }
    [void]$out.Append("X-Forwarded-For: $ip`r`n`r`n")
    # Conexion con el servidor local (se renueva si la cerro)
    if (-not $bs -or $down.IsCompleted) {
      if ($back) { try { $back.Dispose() } catch { } }
      $back = New-Object System.Net.Sockets.TcpClient('127.0.0.1', $backPort)
      $back.NoDelay = $true
      $bs = $back.GetStream()
      $down = $bs.CopyToAsync($ssl)
    }
    $hb = $latin.GetBytes($out.ToString())
    $bs.Write($hb, 0, $hb.Length)
    if ($chunked) { $ssl.CopyTo($bs); return }
    while ($len -gt 0) {
      $n = $ssl.Read($buf, 0, [int][Math]::Min($buf.Length, $len))
      if ($n -le 0) { return }
      $bs.Write($buf, 0, $n); $len -= $n
    }
    $bs.Flush()
  }
}
catch { }
finally { foreach ($d in $ssl, $back, $client) { if ($d) { try { $d.Dispose() } catch { } } } }
'@

$httpsWorker = @'
try {
  $listener = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Any, $httpsPort)
  $listener.Start()
  $state.ok = $true
} catch { $state.error = $_.Exception.Message; return }
$pool = [runspacefactory]::CreateRunspacePool(1, 48)
$pool.Open()
$jobs = New-Object System.Collections.ArrayList
while ($true) {
  for ($i = $jobs.Count - 1; $i -ge 0; $i--) {
    if ($jobs[$i].h.IsCompleted) { try { $jobs[$i].ps.Dispose() } catch { }; $jobs.RemoveAt($i) }
  }
  if (-not $listener.Pending()) { Start-Sleep -Milliseconds 8; continue }
  $c = $listener.AcceptTcpClient()
  $ps = [powershell]::Create(); $ps.RunspacePool = $pool
  [void]$ps.AddScript($handler).AddArgument($c).AddArgument($cert).AddArgument($backPort).AddArgument($state)
  [void]$jobs.Add(@{ ps = $ps; h = $ps.BeginInvoke() })
}
'@

try {
  $httpsCert = Get-HttpsCert
  $httpsRs = [runspacefactory]::CreateRunspace(); $httpsRs.Open()
  foreach ($v in @(@('httpsPort', $HttpsPort), @('cert', $httpsCert), @('backPort', $Port), @('state', $script:httpsState), @('handler', $httpsHandler))) { $httpsRs.SessionStateProxy.SetVariable($v[0], $v[1]) }
  $httpsPs = [powershell]::Create(); $httpsPs.Runspace = $httpsRs
  [void]$httpsPs.AddScript($httpsWorker); [void]$httpsPs.BeginInvoke()
  Write-Output "  Red segura (camara del celular): https://<IP>:$HttpsPort/"
}
catch { $script:httpsState.error = $_.Exception.Message; Write-Output ("Sin acceso https: " + $_.Exception.Message) }

# --- Acceso por internet (tunel de Cloudflare) manejado por el servidor ---
# Con datos\online.json {"enabled": true} el servidor enciende el tunel, lo vigila y lo reinicia
# si se corta. Si el servidor se reinicia (por ejemplo al actualizarse) adopta el tunel que ya
# estaba andando, asi el link no cambia.
$onlineFile = Join-Path $dataDir 'online.json'
$script:tunnel = [hashtable]::Synchronized(@{ state = 'apagado'; url = $null })
$startupLnk = Join-Path ([Environment]::GetFolderPath('Startup')) 'VendiX.lnk'

function Get-OnlineCfg {
  $c = @{ enabled = $false; token = ''; fixedUrl = '' }
  if (Test-Path $onlineFile) {
    try {
      $j = Get-Content $onlineFile -Raw | ConvertFrom-Json
      $c.enabled = [bool]$j.enabled
      if ($j.token) { $c.token = [string]$j.token }
      if ($j.fixedUrl) { $c.fixedUrl = [string]$j.fixedUrl }
    } catch { }
  }
  return $c
}

# Encender VendiX (y el acceso por internet, si esta activado) al iniciar Windows
function Set-Autostart([bool]$on) {
  if ($on) {
    $sh = New-Object -ComObject WScript.Shell
    $s = $sh.CreateShortcut($startupLnk)
    $s.TargetPath = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
    $s.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$(Join-Path $root 'VendiX.ps1')`" -Background"
    $s.WorkingDirectory = $root; $s.WindowStyle = 7; $s.Description = 'Inicia VendiX al prender la PC'
    $ico = Join-Path $root 'vendix.ico'; if (Test-Path $ico) { $s.IconLocation = "$ico,0" }
    $s.Save()
  }
  else { Remove-Item $startupLnk -Force -ErrorAction SilentlyContinue }
}

$tunnelWorker = @'
$exe = Join-Path $root 'tools\cloudflared.exe'
$pidF = Join-Path $dataDir 'tunel.pid'; $urlF = Join-Path $dataDir 'tunel-url.txt'
$log = Join-Path $dataDir 'tunel.log'; $stF = Join-Path $dataDir 'tunel-estado.txt'
$modeF = Join-Path $dataDir 'tunel-modo.txt'
$proc = $null; $url = $null; $ready = $false; $since = Get-Date; $curMode = 'rapido'
$pubUrl = $null; $nextPub = [datetime]::MinValue
function Set-TState($s, $u) { $t.url = $u; $t.state = $s; try { $s | Set-Content $stF -Encoding ASCII } catch { } }   # primero el link, despues el estado
# Publica el link (cifrado con la clave de acceso) en el canal privado del celular
function Publish-Link($u) {
  try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    $sha = [Security.Cryptography.SHA256]::Create()
    $k = $sha.ComputeHash([Text.Encoding]::UTF8.GetBytes('vendix:' + $akey))
    $aes = [Security.Cryptography.Aes]::Create()
    $aes.Mode = [Security.Cryptography.CipherMode]::CBC
    $aes.Padding = [Security.Cryptography.PaddingMode]::PKCS7
    $aes.Key = $k
    $aes.GenerateIV()
    $plain = [Text.Encoding]::UTF8.GetBytes((@{ u = $u; t = (Get-Date).ToUniversalTime().ToString('o') } | ConvertTo-Json -Compress))
    $ct = $aes.CreateEncryptor().TransformFinalBlock($plain, 0, $plain.Length)
    $all = New-Object byte[] ($aes.IV.Length + $ct.Length)
    [Array]::Copy($aes.IV, 0, $all, 0, $aes.IV.Length)
    [Array]::Copy($ct, 0, $all, $aes.IV.Length, $ct.Length)
    $payload = [Convert]::ToBase64String($all)
    Invoke-RestMethod -Method Post -Uri ('https://ntfy.sh/' + $relayTopic) -Body $payload -ContentType 'text/plain' -TimeoutSec 20 | Out-Null
    return $true
  }
  catch { return $false }
}
if (Test-Path $modeF) { try { $curMode = (Get-Content $modeF -Raw).Trim() } catch { } }
# Adoptar un tunel que ya estaba andando
if ((Test-Path $pidF) -and (Test-Path $urlF)) {
  $id = 0
  if ([int]::TryParse((Get-Content $pidF -Raw).Trim(), [ref]$id)) {
    $p = Get-Process -Id $id -ErrorAction SilentlyContinue
    if ($p -and $p.ProcessName -eq 'cloudflared') { $proc = $p; $url = (Get-Content $urlF -Raw).Trim(); $ready = $true; Set-TState 'listo' $url }
  }
}
while ($true) {
  $enabled = $false; $token = ''; $fixed = ''
  if (Test-Path $onlineF) {
    try {
      $oc = Get-Content $onlineF -Raw | ConvertFrom-Json
      $enabled = [bool]$oc.enabled
      if ($oc.token) { $token = [string]$oc.token }
      if ($oc.fixedUrl) { $fixed = ([string]$oc.fixedUrl).TrimEnd('/') }
    } catch { }
  }
  # Link fijo propio (tunel de Cloudflare con token) o link rapido que cambia al reiniciar
  $wantMode = 'rapido'
  if ($token -and $fixed) { $wantMode = 'fijo' }
  if ($proc -and $curMode -ne $wantMode) {
    try { if (-not $proc.HasExited) { $proc.Kill() } } catch { }
    $proc = $null; $url = $null; $ready = $false
    Remove-Item $pidF, $urlF -Force -ErrorAction SilentlyContinue
  }
  if (-not $enabled) {
    if ($proc) {
      try { if (-not $proc.HasExited) { $proc.Kill() } } catch { }
      $proc = $null; $url = $null; $ready = $false
      Remove-Item $pidF, $urlF -Force -ErrorAction SilentlyContinue
    }
    Set-TState 'apagado' $null
    Start-Sleep -Seconds 2; continue
  }
  if (-not (Test-Path $exe)) { Set-TState 'error: falta tools\cloudflared.exe' $null; Start-Sleep -Seconds 10; continue }
  if (-not $proc -or $proc.HasExited) {
    Remove-Item $log, $urlF -Force -ErrorAction SilentlyContinue
    $targs = @('tunnel', '--no-autoupdate', '--http-host-header', "localhost:$port", '--url', "http://localhost:$port")
    if ($wantMode -eq 'fijo') { $targs = @('tunnel', '--no-autoupdate', 'run', '--token', $token) }
    $proc = Start-Process -FilePath $exe -WindowStyle Hidden -PassThru -RedirectStandardError $log -RedirectStandardOutput (Join-Path $dataDir 'tunel-out.log') -ArgumentList $targs
    $proc.Id | Set-Content $pidF -Encoding ASCII
    $curMode = $wantMode
    try { $curMode | Set-Content $modeF -Encoding ASCII } catch { }
    $url = $null; $ready = $false; $since = Get-Date
    Set-TState 'iniciando' $null
  }
  if ($wantMode -eq 'fijo') {
    # Link fijo: el link es siempre el mismo; esta listo cuando Cloudflare registra la conexion
    if (-not $ready) {
      $url = $fixed
      $ok = Select-String -Path $log -Pattern 'Registered tunnel connection' -ErrorAction SilentlyContinue | Select-Object -First 1
      if ($ok) { $ready = $true; $url | Set-Content $urlF -Encoding ASCII; Set-TState 'listo' $url }
      elseif (((Get-Date) - $since).TotalSeconds -gt 60) {
        try { $proc.Kill() } catch { }
        Set-TState 'sin conexion: revisa internet o el token del link fijo' $null
        Start-Sleep -Seconds 30; continue
      }
      else { Set-TState 'preparando' $null }
    }
    Start-Sleep -Seconds 2; continue
  }
  if (-not $url) {
    $m = Select-String -Path $log -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' -ErrorAction SilentlyContinue | Select-Object -Last 1
    if ($m) { $url = $m.Matches[0].Value; $url | Set-Content $urlF -Encoding ASCII }
    elseif (((Get-Date) - $since).TotalSeconds -gt 60) {
      # Sin internet: se reintenta cada 30 segundos
      try { $proc.Kill() } catch { }
      Set-TState 'sin internet: reintentando' $null
      Start-Sleep -Seconds 30; continue
    }
  }
  if ($url -and -not $ready) {
    # El link nuevo tarda unos segundos en existir: se consulta un DNS publico
    try { if (Resolve-DnsName ([Uri]$url).Host -Server 1.1.1.1 -DnsOnly -QuickTimeout -ErrorAction Stop) { Start-Sleep -Seconds 3; $ready = $true } } catch { }
    Set-TState $(if ($ready) { 'listo' } else { 'preparando' }) $url
  }
  # Link nuevo (o cada 6 horas, para que el canal no lo olvide): se avisa a los celulares
  if ($ready -and $url) {
    if ($url -ne $pubUrl) { $pubUrl = $url; $nextPub = [datetime]::MinValue }
    if ((Get-Date) -ge $nextPub) {
      if (Publish-Link $url) { $nextPub = (Get-Date).AddHours(6) } else { $nextPub = (Get-Date).AddMinutes(5) }
    }
  }
  Start-Sleep -Seconds 2
}
'@
try {
  $tunRs = [runspacefactory]::CreateRunspace(); $tunRs.Open()
  foreach ($v in @(@('root', $root), @('dataDir', $dataDir), @('port', $Port), @('t', $script:tunnel), @('onlineF', $onlineFile), @('akey', $script:accessKey), @('relayTopic', $script:relayTopic))) { $tunRs.SessionStateProxy.SetVariable($v[0], $v[1]) }
  $tunPs = [powershell]::Create(); $tunPs.Runspace = $tunRs
  [void]$tunPs.AddScript($tunnelWorker); [void]$tunPs.BeginInvoke()
}
catch { Write-Output ("No se pudo iniciar el acceso por internet: " + $_.Exception.Message) }

# --- Version y actualizaciones desde archivo (firmadas) ---
# Un paquete .vxu trae manifest.json (version + hash SHA-256 de cada archivo), manifest.sig
# (firma RSA hecha con la clave privada del desarrollador) y los archivos en app/.
# Solo se instala si la firma coincide con actualizacion.pub: nadie puede colar un paquete modificado.
$versionFile = Join-Path $root 'version.txt'
$script:version = if (Test-Path $versionFile) { (Get-Content $versionFile -Raw).Trim() } else { '0' }
$script:restart = $false
$PID | Set-Content (Join-Path $dataDir 'servidor.pid') -Encoding ASCII

function Read-ZipEntry($entry) {
  $s = $entry.Open(); $ms = New-Object System.IO.MemoryStream
  try { $s.CopyTo($ms); return , $ms.ToArray() } finally { $s.Dispose() }
}

function Get-Sha256Hex([byte[]]$bytes) {
  $sha = [System.Security.Cryptography.SHA256]::Create()
  try { return ConvertTo-Hex $sha.ComputeHash($bytes) } finally { $sha.Dispose() }
}

function Install-Update([string]$pkg) {
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $pubFile = Join-Path $root 'actualizacion.pub'
  if (-not (Test-Path $pubFile)) { throw 'nokey' }
  try { $zip = [System.IO.Compression.ZipFile]::OpenRead($pkg) } catch { throw 'format' }
  $tmp = Join-Path $env:TEMP ('vendix-upd-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
  try {
    $man = $zip.GetEntry('manifest.json'); $sig = $zip.GetEntry('manifest.sig')
    if (-not $man -or -not $sig) { throw 'format' }
    $manBytes = Read-ZipEntry $man
    $sigBytes = [Convert]::FromBase64String([Text.Encoding]::ASCII.GetString((Read-ZipEntry $sig)).Trim())
    $rsa = New-Object System.Security.Cryptography.RSACryptoServiceProvider
    $rsa.PersistKeyInCsp = $false
    $rsa.FromXmlString((Get-Content $pubFile -Raw))
    $ok = $rsa.VerifyData($manBytes, 'SHA256', $sigBytes)
    $rsa.Dispose()
    if (-not $ok) { throw 'signature' }
    $manifest = [Text.Encoding]::UTF8.GetString($manBytes) | ConvertFrom-Json
    try { if ([version]$manifest.version -lt [version]$script:version) { throw 'older' } } catch { if ($_.Exception.Message -eq 'older') { throw } }
    # Cada archivo tiene que estar en el manifiesto firmado y coincidir con su hash
    $count = 0
    foreach ($f in $manifest.files.PSObject.Properties) {
      $rel = [string]$f.Name
      if ($rel -match '\.\.|^[\\/]|:|^datos[\\/]' ) { throw 'path' }
      $e = $zip.GetEntry('app/' + $rel)
      if (-not $e) { throw 'missing' }
      $bytes = Read-ZipEntry $e
      if ((Get-Sha256Hex $bytes) -ne [string]$f.Value) { throw 'hash' }
      $out = Join-Path $tmp ($rel -replace '/', '\')
      New-Item -ItemType Directory -Force -Path (Split-Path -Parent $out) | Out-Null
      [IO.File]::WriteAllBytes($out, $bytes)
      $count++
    }
    if (-not (Test-Path (Join-Path $tmp 'index.html')) -or -not (Test-Path (Join-Path $tmp 'serve.ps1'))) { throw 'format' }
    # Recien con todo verificado se reemplazan los archivos del programa (los datos no se tocan)
    $null = robocopy $tmp $root /E /R:2 /W:1 /NFL /NDL /NJH /NJS /NP
    if ($LASTEXITCODE -ge 8) { throw 'copy' }
    return @{ version = [string]$manifest.version; files = $count }
  }
  finally {
    $zip.Dispose()
    Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
  }
}

# --- Estado compartido: siempre existe una base con el usuario maestro ---
$script:rev = 0
$boot = Read-Disk
if (-not $boot -or -not $boot.state) {
  # Si habia un archivo de datos que no se pudo leer (por ejemplo tras un corte de luz), se guarda aparte
  if (Test-Path $dataFile) {
    try { Copy-Item -Path $dataFile -Destination (Join-Path $dataDir ('kiosco-danado-' + (Get-Date).ToString('yyyyMMdd-HHmmss') + '.json')) -Force } catch { }
  }
  $boot = [pscustomobject]@{ rev = $script:rev; state = [pscustomobject]@{ users = @() } }
}
if (Repair-Users $boot.state) { Save-State $boot.state }
$boot = $null

# --- Abrir puerto: todas las interfaces (requiere admin) o solo local ---
$listener = $null
$bound = $null
foreach ($prefix in @("http://+:$Port/", "http://localhost:$Port/")) {
  try {
    $candidate = New-Object System.Net.HttpListener
    $candidate.Prefixes.Add($prefix)
    $candidate.Start()
    $listener = $candidate
    $bound = $prefix
    break
  } catch {
    try { $candidate.Close() } catch { }
  }
}
if (-not $bound) { throw "No se pudo abrir el puerto $Port (puede que VendiX ya este abierto o que otro programa lo use)" }
if ($bound -notlike '*+*') {
  Write-Output "ADVERTENCIA: funcionando solo en esta PC. Para usarlo desde otras PCs o el celular, reinstala VendiX y acepta el permiso de administrador."
}

$allowedExt = @('.html', '.js', '.css', '.png', '.jpg', '.jpeg', '.gif', '.svg', '.ico', '.webp', '.woff', '.woff2', '.ttf', '.webmanifest')

while ($listener.IsListening) {
  $ctx = $null
  try {
    $ctx = $listener.GetContext()
    # Un celular que siguio vendiendo sin conexion en un link anterior se pone al dia con este servidor.
    # Se autentica con encabezados (clave de acceso y sesion), nunca con cookies de otro sitio.
    $origin = [string]$ctx.Request.Headers['Origin']
    if ($origin -and $ctx.Request.Url.AbsolutePath.StartsWith('/api/')) {
      try { $ctx.Response.AddHeader('Access-Control-Allow-Origin', $origin); $ctx.Response.AddHeader('Vary', 'Origin') } catch { }
      if ($ctx.Request.HttpMethod -eq 'OPTIONS') {
        try {
          $ctx.Response.AddHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
          $ctx.Response.AddHeader('Access-Control-Allow-Headers', 'Content-Type, X-Vendix-Key, X-Vendix-Session')
          $ctx.Response.AddHeader('Access-Control-Max-Age', '600')
        } catch { }
        $ctx.Response.StatusCode = 204
        continue
      }
    }
    if (-not (Test-Access $ctx)) { Send-Denied $ctx; continue }

    $path = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath)
    $method = $ctx.Request.HttpMethod

    if ($path -eq '/vendix-ca.crt') {
      # Certificado de la autoridad de VendiX, para instalar en el celular (link seguro del Wi-Fi)
      if (Test-Path $caCrt) { Send-Bytes $ctx ([System.IO.File]::ReadAllBytes($caCrt)) 'application/x-x509-ca-cert' }
      else { $ctx.Response.StatusCode = 404 }
    }
    elseif ($path -eq '/api/ping') {
      Send-Json $ctx @{ ok = $true; shared = $true; auth = $true; rev = $script:rev; version = $script:version; serverTime = (Get-Date).ToString('o') }
    }
    elseif (($path -eq '/api/update' -or $path -eq '/api/import-users') -and $method -eq 'POST') {
      $disk = Read-Disk
      $me = if ($disk) { Get-Me $ctx $disk.state } else { $null }
      if (-not $me) { Send-Json $ctx @{ ok = $false; auth = $false; error = 'Sesion vencida' } 401; continue }
      if (-not (Test-IsAdmin $me)) { Send-Json $ctx @{ ok = $false; error = 'forbidden' } 403; continue }

      if ($path -eq '/api/update') {
        $pkg = Join-Path $dataDir 'actualizacion.vxu'
        try {
          $len = $ctx.Request.ContentLength64
          if ($len -le 0 -or $len -gt 80MB) { throw 'size' }
          $fs = [IO.File]::Create($pkg)
          try { $ctx.Request.InputStream.CopyTo($fs) } finally { $fs.Close() }
          $from = $script:version
          $r = Install-Update $pkg
          Write-Output ("Actualizado de $from a " + $r.version + " por " + $me.username)
          Send-Json $ctx @{ ok = $true; from = $from; version = $r.version; files = $r.files }
          $script:restart = $true   # se reinicia apenas se envia la respuesta
        }
        catch {
          $code = [string]$_.Exception.Message
          if ($code -notin 'size', 'format', 'nokey', 'signature', 'older', 'path', 'missing', 'hash', 'copy') { $code = 'error: ' + $code }
          Send-Json $ctx @{ ok = $false; error = $code }
        }
        finally { Remove-Item $pkg -Force -ErrorAction SilentlyContinue }
      }
      else {
        # Usuarios traidos de otro VendiX: se agregan los que no existen, con su PIN
        $b = (Read-Body $ctx) | ConvertFrom-Json
        $users = @($disk.state.users | Where-Object { $_ })
        $norm = { param($x) (([string]$x).ToLowerInvariant() -replace '[^a-z0-9]', '') }
        $added = 0
        foreach ($u in @($b.users | Where-Object { $_ -and $_.username })) {
          $n = & $norm $u.username
          if ($users | Where-Object { (& $norm $(if ($_.username) { $_.username } else { $_.name })) -eq $n }) { continue }
          if ($users | Where-Object { $_.id -eq $u.id }) { Set-Prop $u 'id' ('usr_' + (New-RandomHex 4)) }
          Set-Prop $u 'master' $false
          if ($u.pinKdf -and ([string]$u.pinKdf).Split('$').Count -ne 4) { Remove-Prop $u 'pinKdf' }
          $users += $u; $added++
        }
        if ($added) {
          Set-Prop $disk.state 'users' ([object[]]$users)
          [void](Repair-Users $disk.state)
          $script:rev = $script:rev + 1
          Save-State $disk.state
        }
        Send-Json $ctx @{ ok = $true; added = $added }
      }
    }
    elseif ($path -eq '/api/login' -and $method -eq 'POST') {
      $ip = $ctx.Request.RemoteEndPoint.Address.ToString()
      $fwd = $ctx.Request.Headers['CF-Connecting-IP']
      if (-not $fwd -and $ctx.Request.RemoteEndPoint.Address.ToString() -eq '127.0.0.1') { $fwd = $ctx.Request.Headers['X-Forwarded-For'] }  # acceso https de la red
      if ($fwd) { $ip = $fwd }
      $f = $script:fails[$ip]
      if ($f -and $f.until -gt (Get-Date).Ticks) {
        Send-Json $ctx @{ ok = $false; error = 'Demasiados intentos. Espere un minuto.' } 429
        continue
      }
      $b = (Read-Body $ctx) | ConvertFrom-Json
      $name = (([string]$b.username).Trim().ToLowerInvariant()) -replace '[^a-z0-9]', ''
      $disk = Read-Disk
      $u = $null
      if ($name -and $disk -and $disk.state) {
        $u = @($disk.state.users) | Where-Object {
          $_ -and $_.active -ne $false -and ((([string]$(if ($_.username) { $_.username } else { $_.name })).ToLowerInvariant() -replace '[^a-z0-9]', '') -eq $name)
        } | Select-Object -First 1
      }
      if (-not $u -or -not (Test-PinKdf ([string]$b.pin) ([string]$u.pinKdf))) {
        if (-not $f) { $f = @{ n = 0; until = 0 }; $script:fails[$ip] = $f }
        $f.n++
        if ($f.n -ge 5) { $f.n = 0; $f.until = (Get-Date).AddMinutes(1).Ticks }
        Send-Json $ctx @{ ok = $false; error = 'Usuario o PIN incorrecto' } 401
      }
      else {
        $script:fails.Remove($ip)
        $token = New-RandomHex 32
        $life = if ($b.remember) { (Get-Date).AddDays(30) } else { (Get-Date).AddHours(14) }
        $script:sessions[$token] = @{ userId = $u.id; exp = $life.Ticks }
        Save-Sessions
        $cookie = "vendix_sess=$token; Path=/; HttpOnly; SameSite=Lax"
        if ($b.remember) { $cookie += '; Max-Age=2592000' }
        $ctx.Response.AddHeader('Set-Cookie', $cookie)
        Send-Json $ctx @{ ok = $true; userId = $u.id; token = $token }
      }
    }
    elseif ($path -eq '/api/logout' -and $method -eq 'POST') {
      $t = Get-SessionToken $ctx
      if ($t) { $script:sessions.Remove($t); Save-Sessions }
      $ctx.Response.AddHeader('Set-Cookie', 'vendix_sess=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0')
      Send-Json $ctx @{ ok = $true }
    }
    elseif ($path -eq '/api/pin' -and $method -eq 'POST') {
      $disk = Read-Disk
      $me = Get-Me $ctx $disk.state
      if (-not $me) { Send-Json $ctx @{ ok = $false; auth = $false; error = 'Sesion vencida' } 401; continue }
      $b = (Read-Body $ctx) | ConvertFrom-Json
      $target = @($disk.state.users) | Where-Object { $_ -and $_.id -eq $b.userId } | Select-Object -First 1
      $isAdmin = Test-IsAdmin $me
      if (-not $target) { Send-Json $ctx @{ ok = $false; error = 'Usuario inexistente' } 404 }
      elseif ($target.master -eq $true -and $target.id -ne $me.id) { Send-Json $ctx @{ ok = $false; error = 'Solo el usuario maestro puede cambiar su PIN' } 403 }
      elseif (-not $isAdmin -and $target.id -ne $me.id) { Send-Json $ctx @{ ok = $false; error = 'Sin permiso' } 403 }
      elseif ((-not $isAdmin -or $b.old) -and -not (Test-PinKdf ([string]$b.old) ([string]$target.pinKdf))) { Send-Json $ctx @{ ok = $false; error = 'PIN actual incorrecto' } }
      elseif (([string]$b.pin).Length -lt 8) { Send-Json $ctx @{ ok = $false; error = 'PIN invalido' } 400 }
      else {
        Set-Prop $target 'pinKdf' (New-PinKdf ([string]$b.pin))
        Save-State $disk.state
        Send-Json $ctx @{ ok = $true }
      }
    }
    elseif ($path -like '/api/cam*' -or $path -eq '/api/access' -or $path -eq '/api/online' -or $path -eq '/api/reconexion') {
      $disk = Read-Disk
      $me = if ($disk) { Get-Me $ctx $disk.state } else { $null }
      if (-not $me) { Send-Json $ctx @{ ok = $false; auth = $false; error = 'Sesion vencida' } 401; continue }
      $isAdmin = Test-IsAdmin $me

      if ($path -eq '/api/reconexion') {
        # Para el celular: el canal privado donde se publica el link nuevo y la clave para leerlo
        $oc = Get-OnlineCfg
        $fx = ''
        if ($oc.token -and $oc.fixedUrl) { $fx = $oc.fixedUrl }
        Send-Json $ctx @{ ok = $true; topic = $script:relayTopic; key = $script:accessKey; fixedUrl = $fx; sess = (Get-SessionToken $ctx) }
        continue
      }

      if ($path -eq '/api/access') {
        if (-not (Test-Perm $me 'module:movil')) { Send-Json $ctx @{ ok = $false; error = 'Sin permiso' } 403; continue }
        # Link publico solo cuando el tunel esta listo
        $tState = [string]$script:tunnel.state; $tUrl = $script:tunnel.url
        if ($tState -eq 'listo' -and -not $tUrl) { $tState = 'preparando' }
        $online = if ($tState -eq 'listo') { $tUrl } else { $null }
        $lanIps = @(Get-LanIps)
        $fw = [bool](Get-NetFirewallRule -DisplayName "VendiX $HttpsPort" -ErrorAction SilentlyContinue)
        Send-Json $ctx @{ ok = $true; key = $script:accessKey; lan = @($lanIps | ForEach-Object { "http://${_}:$Port" }); online = $online; network = ($bound -like '*+*')
          lanHttps = @(if ($script:httpsState.ok) { $lanIps | ForEach-Object { "https://${_}:$HttpsPort" } }); httpsFirewall = $fw; httpsError = $script:httpsState.error
          caReady = (Test-Path $caCrt)
          onlineEnabled = (Get-OnlineCfg).enabled; onlineState = $tState; autostart = (Test-Path $startupLnk); admin = $isAdmin
          fixedUrl = (Get-OnlineCfg).fixedUrl; hasToken = [bool](Get-OnlineCfg).token; relay = [bool]$script:relayTopic }
        continue
      }

      if ($path -eq '/api/online' -and $method -eq 'POST') {
        if (-not $isAdmin) { Send-Json $ctx @{ ok = $false; error = 'Solo un administrador cambia esta opcion' } 403; continue }
        $b = (Read-Body $ctx) | ConvertFrom-Json
        $oc = Get-OnlineCfg
        $chg = $false
        if ($null -ne $b.enabled) { $oc.enabled = [bool]$b.enabled; $chg = $true }
        if ($null -ne $b.fixedUrl) {
          # Link fijo propio: https://ventas.midominio.com (vacio = volver al link rapido)
          $fu = ([string]$b.fixedUrl).Trim().TrimEnd('/')
          if ($fu -and $fu -notmatch '^https://[A-Za-z0-9.-]+$') { Send-Json $ctx @{ ok = $false; error = 'El link fijo tiene que ser como https://ventas.tunegocio.com' } 400; continue }
          $oc.fixedUrl = $fu; $chg = $true
        }
        if ($null -ne $b.token) {
          $tk = ([string]$b.token).Trim()
          if ($tk -match '--token\s+(\S+)') { $tk = $Matches[1] }   # si pegan el comando entero de Cloudflare
          if ($tk -and $tk -notmatch '^[A-Za-z0-9._=+/-]{40,}$') { Send-Json $ctx @{ ok = $false; error = 'El token no parece valido: copialo completo desde Cloudflare' } 400; continue }
          $oc.token = $tk; $chg = $true
        }
        if ($chg) { @{ enabled = $oc.enabled; token = $oc.token; fixedUrl = $oc.fixedUrl } | ConvertTo-Json | Set-Content $onlineFile -Encoding ASCII }
        if ($null -ne $b.autostart) { Set-Autostart ([bool]$b.autostart) }
        $oc = Get-OnlineCfg
        Send-Json $ctx @{ ok = $true; onlineEnabled = $oc.enabled; autostart = (Test-Path $startupLnk); onlineState = $script:tunnel.state; fixedUrl = $oc.fixedUrl; hasToken = [bool]$oc.token }
        continue
      }

      if (-not (Test-Perm $me 'module:camaras')) { Send-Json $ctx @{ ok = $false; error = 'Sin permiso' } 403; continue }

      if ($path -eq '/api/cams' -and $method -eq 'GET') {
        $list = @(Get-Cams | ForEach-Object {
          if ($isAdmin) { [ordered]@{ id = $_.id; name = $_.name; url = $_.url; user = $_.user; hasPass = [bool]$_.pass } }
          else { [ordered]@{ id = $_.id; name = $_.name } }
        })
        Send-Json $ctx @{ ok = $true; admin = $isAdmin; cams = $list }
      }
      elseif ($path -eq '/api/cams' -and $method -eq 'POST') {
        if (-not $isAdmin) { Send-Json $ctx @{ ok = $false; error = 'Solo un administrador configura las camaras' } 403; continue }
        $b = (Read-Body $ctx) | ConvertFrom-Json
        $old = Get-Cams
        $out = @()
        foreach ($c in @($b.cams | Where-Object { $_ })) {
          $prev = $old | Where-Object { $_.id -eq $c.id } | Select-Object -First 1
          $id = if ($c.id) { [string]$c.id -replace '[^A-Za-z0-9_-]', '' } else { '' }
          if (-not $id) { $id = 'cam_' + (New-RandomHex 4) }
          $pass = if ($null -ne $c.pass) { [string]$c.pass } elseif ($prev) { [string]$prev.pass } else { '' }
          $out += [ordered]@{ id = $id; name = [string]$c.name; url = ([string]$c.url).Trim(); user = [string]$c.user; pass = $pass }
        }
        Save-Cams $out
        Send-Json $ctx @{ ok = $true }
      }
      elseif ($path -eq '/api/cam-test' -and $method -eq 'POST') {
        if (-not $isAdmin) { Send-Json $ctx @{ ok = $false; error = 'Sin permiso' } 403; continue }
        $b = (Read-Body $ctx) | ConvertFrom-Json
        $pass = [string]$b.pass
        if ($null -eq $b.pass -and $b.id) {
          $prev = Get-Cams | Where-Object { $_.id -eq $b.id } | Select-Object -First 1
          if ($prev) { $pass = [string]$prev.pass }
        }
        try {
          $bytes = Get-CamFrame ([pscustomobject]@{ url = $b.url; user = $b.user; pass = $pass })
          Send-Json $ctx @{ ok = $true; size = $bytes.Length; preview = 'data:image/jpeg;base64,' + [Convert]::ToBase64String($bytes) }
        }
        catch { Send-Json $ctx @{ ok = $false; error = (Get-CamError $_.Exception) } }
      }
      elseif ($path -match '^/api/cam/([A-Za-z0-9_-]+)$' -and $method -eq 'GET') {
        $camId = $Matches[1]
        if (-not (@($script:camShared['cams']) | Where-Object { $_ -and $_.id -eq $camId })) { Send-Json $ctx @{ ok = $false; error = 'missing' } 404; continue }
        $now = [DateTime]::UtcNow.Ticks
        $script:camShared['want:' + $camId] = $now
        $img = $script:camShared['img:' + $camId]
        if ($img -and $img.err -and ($now - $img.tried) -lt 450000000) { Send-Json $ctx @{ ok = $false; error = $img.err } 502 }
        elseif ($img -and $img.bytes -and ($now - $img.at) -lt 150000000) { Send-Bytes $ctx $img.bytes 'image/jpeg' }
        else { Send-Json $ctx @{ ok = $false; error = 'loading' } 503 }  # el capturador la esta buscando
      }
      else { $ctx.Response.StatusCode = 404 }
    }
    elseif ($path -eq '/api/state' -and $method -eq 'GET') {
      $disk = Read-Disk
      $me = if ($disk) { Get-Me $ctx $disk.state } else { $null }
      if (-not $me) { Send-Json $ctx @{ ok = $false; auth = $false; rev = $script:rev } 401 }
      else { Send-Json $ctx @{ ok = $true; rev = $script:rev; me = $me.id; state = (Get-PublicState $disk.state $me) } }
    }
    elseif ($path -eq '/api/state' -and $method -eq 'POST') {
      $disk = Read-Disk
      $me = if ($disk) { Get-Me $ctx $disk.state } else { $null }
      if (-not $me) { Send-Json $ctx @{ ok = $false; auth = $false; error = 'Sesion vencida' } 401; continue }
      $payload = (Read-Body $ctx) | ConvertFrom-Json
      $new = $payload.state
      if ($null -eq $new) { Send-Json $ctx @{ ok = $false; error = 'Sin estado' } 400; continue }
      if ($null -eq $payload.rev -or [int]$payload.rev -ne $script:rev) {
        # Otra PC guardo antes: el navegador combina sus cambios con estos y reintenta
        Send-Json $ctx @{ ok = $false; conflict = $true; rev = $script:rev; me = $me.id; state = (Get-PublicState $disk.state $me) } 409
        continue
      }

      $diskUsers = @($disk.state.users | Where-Object { $_ })
      $diskMaster = Get-Master $diskUsers
      if (Test-IsAdmin $me) {
        $incoming = @()
        if ($new.users) { $incoming = @($new.users | Where-Object { $_ }) }
        foreach ($u in $incoming) {
          $old = $diskUsers | Where-Object { $_.id -eq $u.id } | Select-Object -First 1
          $isMasterRow = $diskMaster -and $u.id -eq $diskMaster.id
          if (-not $isMasterRow -and $u.master -eq $true) { Set-Prop $u 'master' $false }
          Remove-Prop $u 'pinKdf'   # nunca se acepta un hash armado por el navegador
          if ($u.pinHash -and (-not $isMasterRow -or $me.id -eq $diskMaster.id)) { Set-Prop $u 'pinKdf' (New-PinKdf ([string]$u.pinHash)) }
          elseif ($old -and $old.pinKdf) { Set-Prop $u 'pinKdf' $old.pinKdf }
          Remove-Prop $u 'pinHash'
          Remove-Prop $u 'pin'
        }
        if ($diskMaster -and -not ($incoming | Where-Object { $_.id -eq $diskMaster.id })) { $incoming += $diskMaster }
        Set-Prop $new 'users' ([object[]]$incoming)
      }
      else {
        Set-Prop $new 'users' ([object[]]$diskUsers)
      }

      if (-not (Test-Perm $me 'action:settings') -and $disk.state.meta) {
        # Sin permiso de configuracion solo avanza la numeracion de comprobantes
        $meta = $disk.state.meta
        if ($new.meta -and $new.meta.sequence) { Set-Prop $meta 'sequence' $new.meta.sequence }
        Set-Prop $new 'meta' $meta
      }

      [void](Repair-Users $new)
      $script:rev = $script:rev + 1
      Save-State $new
      Send-Json $ctx @{ ok = $true; rev = $script:rev }
    }
    else {
      $rel = $path.TrimStart('/')
      if ([string]::IsNullOrWhiteSpace($rel)) { $rel = 'index.html' }
      $lowerRel = $rel.ToLowerInvariant()
      if ($lowerRel.StartsWith('datos/') -or $lowerRel.StartsWith('tools/') -or $lowerRel.StartsWith('.') -or $lowerRel -match '(^|/)\.git') {
        $ctx.Response.StatusCode = 403
      }
      else {
        $file = [System.IO.Path]::GetFullPath((Join-Path $root $rel))
        $rootPrefix = [System.IO.Path]::GetFullPath($root).TrimEnd([char]'\') + [char]'\'
        if (-not $file.StartsWith($rootPrefix, [System.StringComparison]::OrdinalIgnoreCase)) {
          $ctx.Response.StatusCode = 403
        }
        elseif (Test-Path $file -PathType Leaf) {
          $ext = [System.IO.Path]::GetExtension($file).ToLowerInvariant()
          if ($allowedExt -notcontains $ext) { $ctx.Response.StatusCode = 403 }
          else {
            $ct = switch ($ext) {
              '.html' { 'text/html; charset=utf-8' }
              '.js'   { 'application/javascript; charset=utf-8' }
              '.css'  { 'text/css; charset=utf-8' }
              '.png'  { 'image/png' }
              '.jpg'  { 'image/jpeg' }
              '.jpeg' { 'image/jpeg' }
              '.gif'  { 'image/gif' }
              '.svg'  { 'image/svg+xml' }
              '.ico'  { 'image/x-icon' }
              '.webp' { 'image/webp' }
              '.woff' { 'font/woff' }
              '.woff2'{ 'font/woff2' }
              '.ttf'  { 'font/ttf' }
              '.webmanifest' { 'application/manifest+json; charset=utf-8' }
              default { 'application/octet-stream' }
            }
            $bytes = [System.IO.File]::ReadAllBytes($file)
            $ctx.Response.ContentType = $ct
            $ctx.Response.AddHeader('Cache-Control', 'no-cache')
            $ctx.Response.ContentLength64 = $bytes.Length
            $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
          }
        }
        else { $ctx.Response.StatusCode = 404 }
      }
    }
  }
  catch {
    try { if ($ctx) { $ctx.Response.StatusCode = 500 } } catch { }
    Write-Output ("Error: " + $_.Exception.Message)
  }
  finally {
    try { if ($ctx) { $ctx.Response.Close() } } catch { }
  }
  if ($script:restart) {
    # Despues de una actualizacion: arranca el servidor nuevo y este se cierra
    $ps = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
    $log = Join-Path $dataDir 'servidor.log'; $err = Join-Path $dataDir 'servidor-error.log'
    try { $listener.Stop(); $listener.Close() } catch { }
    Start-Process cmd.exe -WindowStyle Hidden -ArgumentList "/c timeout /t 2 /nobreak >nul & `"$ps`" -NoProfile -ExecutionPolicy Bypass -File `"$(Join-Path $root 'serve.ps1')`" -Port $Port > `"$log`" 2> `"$err`""
    exit 0
  }
}
