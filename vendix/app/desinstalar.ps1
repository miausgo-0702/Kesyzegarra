# ============================================================
# VendiX - Desinstalador
# ============================================================
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
function Ask([string]$text, [string]$buttons = 'YesNo', [string]$icon = 'Question') {
  return [System.Windows.Forms.MessageBox]::Show($text, 'Desinstalar VendiX', $buttons, $icon)
}

try {
  if ((Ask "¿Querés desinstalar VendiX de esta PC?") -ne 'Yes') { exit }

  # Apagar el servidor y el acceso por internet
  Get-CimInstance Win32_Process -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -and ($_.CommandLine.Contains((Join-Path $root 'serve.ps1')) -or ($_.Name -eq 'cloudflared.exe' -and $_.CommandLine.Contains($root))) } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }

  # Copia de seguridad de los datos (por defecto, sí)
  $backup = $null
  $datos = Join-Path $root 'datos'
  if (Test-Path (Join-Path $datos 'kiosco-compartido.json')) {
    $r = Ask "¿Guardar una copia de los datos (productos, ventas, clientes) en la carpeta Documentos?`n`nSi elegís No, los datos se borran para siempre." 'YesNoCancel'
    if ($r -eq 'Cancel') { exit }
    if ($r -eq 'Yes') {
      $backup = Join-Path ([Environment]::GetFolderPath('MyDocuments')) ('VendiX-respaldo-' + (Get-Date -Format 'yyyy-MM-dd_HHmm'))
      New-Item -ItemType Directory -Force -Path $backup | Out-Null
      Get-ChildItem $datos -File | Where-Object { $_.Name -notmatch '\.(log|pid)$' -and $_.Name -ne 'sesiones.json' } | Copy-Item -Destination $backup -Force
    }
  }

  # Iconos y registro de Windows
  Remove-Item (Join-Path ([Environment]::GetFolderPath('Desktop')) 'VendiX.lnk') -Force -ErrorAction SilentlyContinue
  Remove-Item (Join-Path ([Environment]::GetFolderPath('Startup')) 'VendiX.lnk') -Force -ErrorAction SilentlyContinue
  Remove-Item (Join-Path ([Environment]::GetFolderPath('Programs')) 'VendiX') -Recurse -Force -ErrorAction SilentlyContinue
  Remove-Item 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\VendiX' -Recurse -Force -ErrorAction SilentlyContinue

  # La carpeta se borra apenas termina este script
  Set-Location $env:TEMP
  Start-Process cmd.exe -WindowStyle Hidden -ArgumentList "/c timeout /t 2 /nobreak >nul & rmdir /s /q `"$root`""

  $msg = 'VendiX se desinstaló.'
  if ($backup) { $msg += "`n`nTus datos quedaron guardados en:`n$backup`n`nSi volvés a instalar VendiX, copiá esos archivos a la carpeta datos de la nueva instalación (con VendiX apagado) y vas a tener todo como estaba." }
  [void](Ask $msg 'OK' 'Information')
}
catch {
  [void](Ask ("No se pudo desinstalar VendiX:`n`n" + $_.Exception.Message) 'OK' 'Error')
}
