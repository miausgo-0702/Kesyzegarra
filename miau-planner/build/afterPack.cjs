// Hook de electron-builder: pone el ícono oficial de MIAU y los datos de versión en el .exe
// usando `resedit` (JavaScript puro). Así el instalador de Windows se puede generar también
// desde Linux/macOS sin `wine`.
const fs = require('node:fs')
const path = require('node:path')

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return
  const ResEdit = await import('resedit')
  const { appInfo } = context.packager
  const exePath = path.join(context.appOutDir, `${appInfo.productFilename}.exe`)
  const icoPath = path.join(context.packager.projectDir, 'build', 'icon.ico')

  const exe = ResEdit.NtExecutable.from(fs.readFileSync(exePath), { ignoreCert: true })
  const res = ResEdit.NtExecutableResource.from(exe)

  // Ícono: reemplaza el grupo de íconos existente de Electron por el de MIAU
  const iconFile = ResEdit.Data.IconFile.from(fs.readFileSync(icoPath))
  const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries)
  const target = groups[0] ?? { id: 1, lang: 1033 }
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(
    res.entries,
    target.id,
    target.lang,
    iconFile.icons.map((i) => i.data)
  )

  // Información de versión (Propiedades → Detalles del .exe)
  const [vi] = ResEdit.Resource.VersionInfo.fromEntries(res.entries)
  const [maj, min, patch] = appInfo.version.split('.').map(Number)
  vi.setFileVersion(maj, min, patch, 0, 1033)
  vi.setProductVersion(maj, min, patch, 0, 1033)
  const lang = vi.getAllLanguagesForStringValues()[0] ?? { lang: 1033, codepage: 1200 }
  vi.setStringValues(lang, {
    ProductName: appInfo.productName,
    FileDescription: 'MIAU Planner - Calendario Editorial para Community Managers',
    CompanyName: 'MIAU Estudio Creativo',
    LegalCopyright: '© MIAU Estudio Creativo',
    OriginalFilename: `${appInfo.productFilename}.exe`,
    InternalName: appInfo.productFilename,
    FileVersion: appInfo.version,
    ProductVersion: appInfo.version
  })
  vi.outputToResourceEntries(res.entries)

  res.outputResource(exe)
  fs.writeFileSync(exePath, Buffer.from(exe.generate()))
  console.log(`  • MIAU: ícono y versión aplicados a ${path.basename(exePath)}`)
}
