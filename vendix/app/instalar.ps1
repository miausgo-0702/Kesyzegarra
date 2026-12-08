# ============================================================
# VendiX - Instalador
# Lo ejecuta VendiX-Setup.exe (o se puede correr desde la carpeta del programa).
# Instala en %LOCALAPPDATA%\VendiX, conserva los datos si ya estaba instalado,
# crea los iconos y configura la red una sola vez.
# ============================================================
# -Prueba: instala en -Destino sin ventanas, iconos, registro ni cambios de red (para verificar el paquete)
param([switch]$Silent, [switch]$Prueba, [string]$Destino, [string]$BuscarEn)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()
if ($Prueba) { $Silent = $true }

$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$dest = if ($Destino) { $Destino } else { Join-Path $env:LOCALAPPDATA 'VendiX' }
$port = 8099
$version = '2'
foreach ($vf in (Join-Path $here 'version.txt')) { if (Test-Path $vf) { $version = (Get-Content $vf -Raw).Trim() } }

function Show-Msg([string]$text, [string]$icon = 'Information', [string]$buttons = 'OK') {
  if ($Silent) { return 'OK' }
  return [System.Windows.Forms.MessageBox]::Show($text, 'Instalador de VendiX', $buttons, $icon)
}

# --- Ventana de progreso ---
$form = $null
if (-not $Silent) {
  $form = New-Object System.Windows.Forms.Form
  $form.Text = 'Instalando VendiX'; $form.Size = New-Object System.Drawing.Size(440, 170)
  $form.StartPosition = 'CenterScreen'; $form.FormBorderStyle = 'FixedDialog'; $form.MaximizeBox = $false; $form.MinimizeBox = $false; $form.TopMost = $true
  $title = New-Object System.Windows.Forms.Label
  $title.Text = 'Instalando VendiX...'; $title.Font = New-Object System.Drawing.Font('Segoe UI', 12, [System.Drawing.FontStyle]::Bold)
  $title.Location = New-Object System.Drawing.Point(20, 15); $title.Size = New-Object System.Drawing.Size(390, 26)
  $step = New-Object System.Windows.Forms.Label
  $step.Font = New-Object System.Drawing.Font('Segoe UI', 9); $step.Location = New-Object System.Drawing.Point(20, 48); $step.Size = New-Object System.Drawing.Size(390, 20)
  $bar = New-Object System.Windows.Forms.ProgressBar
  $bar.Location = New-Object System.Drawing.Point(20, 78); $bar.Size = New-Object System.Drawing.Size(385, 22); $bar.Maximum = 7
  $form.Controls.AddRange(@($title, $step, $bar))
  $form.Show(); [System.Windows.Forms.Application]::DoEvents()
}
function Set-Step([int]$n, [string]$text) {
  if (-not $form) { return }
  $step.Text = $text; $bar.Value = [Math]::Min($n, $bar.Maximum)
  [System.Windows.Forms.Application]::DoEvents()
}

# Cantidad de datos de un kiosco-compartido.json ($null si no existe o esta vacio)
function Get-DataInfo([string]$file) {
  if (-not (Test-Path $file)) { return $null }
  try {
    $j = Get-Content $file -Raw -Encoding UTF8 | ConvertFrom-Json
    $st = if ($j.state) { $j.state } else { $j }
    $info = @{ products = @($st.products | Where-Object { $_ }).Count; sales = @($st.sales | Where-Object { $_ }).Count; customers = @($st.customers | Where-Object { $_ }).Count }
    if ($info.products + $info.sales + $info.customers -eq 0) { return $null }
    return $info
  } catch { return $null }
}

# Busca carpetas "datos" de VendiX anteriores (Escritorio, Documentos, Descargas, C:\VendiX); devuelve la mas reciente
function Find-OldData {
  $roots = @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('MyDocuments'), (Join-Path $env:USERPROFILE 'Downloads'), 'C:\VendiX')
  if ($BuscarEn) { $roots = @($BuscarEn) }
  $best = $null
  foreach ($r in ($roots | Select-Object -Unique)) {
    if (-not $r -or -not (Test-Path $r)) { continue }
    Get-ChildItem $r -Filter 'kiosco-compartido.json' -Recurse -Depth 4 -File -ErrorAction SilentlyContinue |
      Where-Object { $_.Directory.Name -eq 'datos' -and -not $_.FullName.StartsWith($dest, [StringComparison]::OrdinalIgnoreCase) } |
      ForEach-Object {
        $info = Get-DataInfo $_.FullName
        if ($info -and (-not $best -or $_.LastWriteTime -gt $best.date)) { $best = @{ dir = $_.DirectoryName; info = $info; date = $_.LastWriteTime } }
      }
  }
  return $best
}

$tmp = $null
try {
  # 1) Origen: el paquete del instalador (vendix.zip) o esta misma carpeta
  Set-Step 1 'Preparando archivos...'
  $src = $here
  $zip = Join-Path $here 'vendix.zip'
  if (Test-Path $zip) {
    $tmp = Join-Path $env:TEMP ('vendix-setup-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [System.IO.Compression.ZipFile]::ExtractToDirectory($zip, $tmp)
    $src = $tmp
  }
  if (-not (Test-Path (Join-Path $src 'index.html'))) { throw 'El instalador está incompleto (falta index.html). Descargalo de nuevo.' }

  # 2) Si VendiX esta abierto, se apaga para poder actualizarlo
  Set-Step 2 'Cerrando VendiX si estaba abierto...'
  $serveDest = Join-Path $dest 'serve.ps1'
  Get-CimInstance Win32_Process -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -and ($_.CommandLine.Contains($serveDest) -or ($_.Name -eq 'cloudflared.exe' -and $_.CommandLine.Contains($dest))) } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  Start-Sleep -Milliseconds 500

  # 3) Copiar el programa sin tocar los datos existentes
  Set-Step 3 'Copiando VendiX...'
  $update = Test-Path (Join-Path $dest 'datos\kiosco-compartido.json')
  New-Item -ItemType Directory -Force -Path $dest | Out-Null
  $null = robocopy $src $dest /E /XD (Join-Path $src 'datos') (Join-Path $src '_build') /XF ACCESO_RED.txt ACCESO_ONLINE.txt /R:2 /W:1 /NFL /NDL /NJH /NJS /NP
  if ($LASTEXITCODE -ge 8) { throw "No se pudieron copiar los archivos (codigo $LASTEXITCODE). Cerrá VendiX y volvé a intentar." }
  New-Item -ItemType Directory -Force -Path (Join-Path $dest 'datos') | Out-Null
  if (-not $update) { Copy-Item (Join-Path $src 'datos\kiosco-compartido.json') (Join-Path $dest 'datos\kiosco-compartido.json') -Force }

  # 3b) Datos de un VendiX anterior en otra carpeta: se ofrece traerlos (el original no se toca)
  $migrated = $null
  if (-not (Get-DataInfo (Join-Path $dest 'datos\kiosco-compartido.json'))) {
    Set-Step 3 'Buscando datos de un VendiX anterior...'
    $found = Find-OldData
    if ($found) {
      $i = $found.info
      $q = "Encontramos datos de un VendiX anterior:`n`n$($found.dir)`n`n$($i.products) productos · $($i.sales) ventas · $($i.customers) clientes`nÚltimo cambio: $($found.date.ToString('dd/MM/yyyy HH:mm'))`n`n¿Pasarlos a esta instalación? (la carpeta anterior queda como está)"
      if ($Prueba -or (Show-Msg $q 'Question' 'YesNo') -eq 'Yes') {
        foreach ($n in 'kiosco-compartido.json', 'camaras.json', 'acceso.json') {
          $f = Join-Path $found.dir $n
          if (Test-Path $f) { Copy-Item $f (Join-Path $dest "datos\$n") -Force }
        }
        $migrated = $found.dir
      }
    }
  }
  # Archivos de versiones anteriores que ya no se usan
  foreach ($old in 'Iniciar VendiX.bat', 'Iniciar VendiX Online.bat', 'Detener VendiX.bat', 'Instalar VendiX.bat', 'iniciar-online.ps1', 'LEEME_INSTALACION.txt') {
    Remove-Item (Join-Path $dest $old) -Force -ErrorAction SilentlyContinue
  }
  Get-ChildItem $dest -Recurse -File | Unblock-File -ErrorAction SilentlyContinue
  if ($Prueba) { Write-Output "OK: instalado en $dest (actualizacion: $update; datos traidos de: $migrated)"; exit 0 }

  # 4) Iconos: Escritorio y menu Inicio
  Set-Step 4 'Creando íconos...'
  $ps = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
  $ico = Join-Path $dest 'vendix.ico'
  $shell = New-Object -ComObject WScript.Shell
  function New-Shortcut([string]$path, [string]$script, [string]$extra, [string]$desc) {
    $s = $shell.CreateShortcut($path)
    $s.TargetPath = $ps
    $s.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$(Join-Path $dest $script)`" $extra".Trim()
    $s.WorkingDirectory = $dest
    $s.IconLocation = "$ico,0"
    $s.WindowStyle = 7
    $s.Description = $desc
    $s.Save()
  }
  $desktop = [Environment]::GetFolderPath('Desktop')
  $menu = Join-Path ([Environment]::GetFolderPath('Programs')) 'VendiX'
  New-Item -ItemType Directory -Force -Path $menu | Out-Null
  New-Shortcut (Join-Path $desktop 'VendiX.lnk') 'VendiX.ps1' '' 'Abrir VendiX'
  New-Shortcut (Join-Path $menu 'VendiX.lnk') 'VendiX.ps1' '' 'Abrir VendiX'
  New-Shortcut (Join-Path $menu 'VendiX Online (celular e internet).lnk') 'VendiX.ps1' '-Online' 'Abrir VendiX y habilitar el acceso desde internet'
  New-Shortcut (Join-Path $menu 'Apagar VendiX.lnk') 'VendiX.ps1' '-Stop' 'Apagar el servidor de VendiX'
  New-Shortcut (Join-Path $menu 'Desinstalar VendiX.lnk') 'desinstalar.ps1' '' 'Desinstalar VendiX'
  Remove-Item (Join-Path $desktop 'VendiX Online.lnk') -Force -ErrorAction SilentlyContinue

  # 5) Uso en red (otras PCs y celulares): se pide permiso de administrador una sola vez
  Set-Step 5 'Configurando el uso en red...'
  $aclOk = ((netsh http show urlacl url=http://+:$port/ 2>$null) -join ' ') -match [regex]::Escape("+:$port/")
  $httpsPort = $port + 344   # acceso seguro de la red (cámara del celular)
  $fwOk = [bool](Get-NetFirewallRule -DisplayName "VendiX $port" -ErrorAction SilentlyContinue) -and [bool](Get-NetFirewallRule -DisplayName "VendiX $httpsPort" -ErrorAction SilentlyContinue)
  $netOk = $aclOk -and $fwOk
  if (-not $netOk) {
    $cmd = "netsh http delete urlacl url=http://+:$port/ | Out-Null; netsh http add urlacl url=http://+:$port/ sddl='D:(A;;GX;;;WD)' | Out-Null; " +
      "foreach (`$p in $port, $httpsPort) { Remove-NetFirewallRule -DisplayName ('VendiX ' + `$p) -ErrorAction SilentlyContinue; " +
      "New-NetFirewallRule -DisplayName ('VendiX ' + `$p) -Direction Inbound -Protocol TCP -LocalPort `$p -Action Allow -Profile Any -RemoteAddress LocalSubnet | Out-Null }"
    try {
      $p = Start-Process $ps -Verb RunAs -Wait -PassThru -WindowStyle Hidden -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', $cmd)
      $netOk = ((netsh http show urlacl url=http://+:$port/ 2>$null) -join ' ') -match [regex]::Escape("+:$port/")
    } catch { $netOk = $false }  # el usuario no acepto el permiso
  }

  # 6) Aparece en "Aplicaciones instaladas" de Windows para poder desinstalarlo
  Set-Step 6 'Registrando VendiX en Windows...'
  $reg = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\VendiX'
  New-Item -Path $reg -Force | Out-Null
  $vals = @{
    DisplayName = 'VendiX - Sistema de ventas'; Publisher = 'VendiX'
    DisplayVersion = $(if (Test-Path (Join-Path $dest 'version.txt')) { (Get-Content (Join-Path $dest 'version.txt') -Raw).Trim() } else { $version })
    InstallLocation = $dest; DisplayIcon = $ico
    UninstallString = "`"$ps`" -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$(Join-Path $dest 'desinstalar.ps1')`""
  }
  foreach ($k in $vals.Keys) { Set-ItemProperty -Path $reg -Name $k -Value $vals[$k] }
  Set-ItemProperty -Path $reg -Name NoModify -Value 1 -Type DWord
  Set-ItemProperty -Path $reg -Name NoRepair -Value 1 -Type DWord

  Set-Step 7 'Listo'
  if ($form) { $form.Close() }

  $msg = if ($migrated) { "VendiX quedó instalado con los datos que tenías en:`n$migrated`n`nEntrá con tu mismo usuario y PIN de antes." }
         elseif ($update) { "VendiX se actualizó correctamente.`nTus datos se conservaron." }
         else { "VendiX quedó instalado.`n`nPara entrar:  usuario  admin   -   PIN  1234`n(cambiá el PIN apenas ingreses)." }
  $msg += "`n`nUsá el ícono VendiX del Escritorio para abrirlo."
  if (-not $netOk) { $msg += "`n`nAtención: no se dio el permiso de administrador, así que por ahora VendiX funciona solo en esta PC. Para usarlo desde otras PCs o el celular, volvé a ejecutar el instalador y aceptá el permiso." }
  $msg += "`n`n¿Abrir VendiX ahora?"
  if ((Show-Msg $msg 'Information' 'YesNo') -eq 'Yes') {
    Start-Process $ps -WindowStyle Hidden -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', ('"' + (Join-Path $dest 'VendiX.ps1') + '"'))
  }
  exit 0
}
catch {
  if ($form) { $form.Close() }
  if ($Prueba) { Write-Output ("ERROR: " + $_.Exception.Message) }
  [void](Show-Msg ("No se pudo instalar VendiX:`n`n" + $_.Exception.Message) 'Error')
  exit 1
}
finally {
  if ($tmp -and (Test-Path $tmp)) { Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue }
}
