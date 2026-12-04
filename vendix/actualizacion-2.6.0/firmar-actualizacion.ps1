# ============================================================
# VendiX - Firmar la actualizacion de VendiX
# Toma el paquete "SIN-FIRMA", lo firma con tu clave privada (_build\clave-privada.xml)
# y deja listo VendiX-Actualizacion-X.Y.Z.vxu para instalar como siempre.
# Antes de entregarlo comprueba la firma con la clave publica que ya tienen tus VendiX:
# si la clave no es la correcta, no genera nada.
# La clave NO se copia a ningun lado ni se incluye en el paquete.
# ============================================================
param([string]$Clave)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem, System.Windows.Forms

$here = Split-Path -Parent $MyInvocation.MyCommand.Path
function Fin([string]$msg, [bool]$ok) {
  Write-Host ''
  if ($ok) { Write-Host $msg -ForegroundColor Green } else { Write-Host $msg -ForegroundColor Red }
  Write-Host ''
  Read-Host 'Presiona Enter para cerrar' | Out-Null
  if ($ok) { exit 0 } else { exit 2 }
}

# 1) Paquete sin firma (en esta misma carpeta)
$src = Get-ChildItem -Path $here -Filter 'VendiX-Actualizacion-*-SIN-FIRMA.zip' | Sort-Object LastWriteTime -Descending | Select-Object -First 1
if (-not $src) { Fin 'No encontre el archivo VendiX-Actualizacion-...-SIN-FIRMA.zip en esta carpeta.' $false }
$name = $src.Name -replace '-SIN-FIRMA\.zip$', '.vxu'
$dst = Join-Path $here $name
Write-Host "Paquete: $($src.Name)"

# 2) Clave privada: la que se indique, o se busca en los lugares de siempre, o se pide
if (-not $Clave) {
  $cands = @(
    (Join-Path $here 'clave-privada.xml'),
    (Join-Path $here '_build\clave-privada.xml'),
    (Join-Path (Split-Path -Parent $here) '_build\clave-privada.xml'),
    (Join-Path (Split-Path -Parent (Split-Path -Parent $here)) '_build\clave-privada.xml')
  )
  $Clave = $cands | Where-Object { Test-Path $_ } | Select-Object -First 1
}
if (-not $Clave) {
  $dlg = New-Object System.Windows.Forms.OpenFileDialog
  $dlg.Title = 'Elegi tu clave privada de VendiX (_build\clave-privada.xml)'
  $dlg.Filter = 'Clave privada (clave-privada.xml)|*.xml'
  if ($dlg.ShowDialog() -ne 'OK') { Fin 'No se eligio la clave privada. No se genero nada.' $false }
  $Clave = $dlg.FileName
}
Write-Host "Clave:   $Clave"

$rsa = New-Object System.Security.Cryptography.RSACryptoServiceProvider
$rsa.PersistKeyInCsp = $false
try { $rsa.FromXmlString((Get-Content $Clave -Raw)) } catch { Fin 'Ese archivo no es una clave valida.' $false }
if ($rsa.PublicOnly) { Fin 'Ese archivo es la clave PUBLICA. Se necesita clave-privada.xml (carpeta _build).' $false }

# 3) Se firma una copia (el paquete original no se toca)
if (Test-Path $dst) { Remove-Item $dst -Force }
Copy-Item $src.FullName $dst
$ok = $false
$zip = [System.IO.Compression.ZipFile]::Open($dst, 'Update')
try {
  $man = $zip.GetEntry('manifest.json')
  if (-not $man) { throw 'El paquete no tiene manifest.json' }
  $s = $man.Open(); $ms = New-Object System.IO.MemoryStream
  try { $s.CopyTo($ms) } finally { $s.Dispose() }
  $manBytes = $ms.ToArray()

  $sig = $rsa.SignData($manBytes, 'SHA256')

  # 4) Comprobacion con la clave publica que tienen instalada tus VendiX (viene en el paquete)
  $pubEntry = $zip.GetEntry('app/actualizacion.pub')
  $s = $pubEntry.Open(); $rd = New-Object System.IO.StreamReader($s)
  try { $pubXml = $rd.ReadToEnd() } finally { $rd.Dispose() }
  $pub = New-Object System.Security.Cryptography.RSACryptoServiceProvider
  $pub.PersistKeyInCsp = $false
  $pub.FromXmlString($pubXml)
  $ok = $pub.VerifyData($manBytes, 'SHA256', $sig)
  $pub.Dispose()

  if ($ok) {
    $old = $zip.GetEntry('manifest.sig'); if ($old) { $old.Delete() }
    $e = $zip.CreateEntry('manifest.sig')
    $w = New-Object System.IO.StreamWriter($e.Open(), (New-Object System.Text.ASCIIEncoding))
    try { $w.Write([Convert]::ToBase64String($sig)) } finally { $w.Dispose() }
  }
}
finally { $zip.Dispose(); $rsa.Dispose() }

if (-not $ok) {
  Remove-Item $dst -Force -ErrorAction SilentlyContinue
  Fin 'Esta clave NO coincide con la de tus VendiX instalados: la actualizacion seria rechazada. No se genero nada.' $false
}
Fin "Listo: $name`nInstalalo como siempre: Configuracion > Actualizar VendiX > Elegir archivo de actualizacion.`nTus datos no se tocan: solo se reemplazan los archivos del programa." $true
