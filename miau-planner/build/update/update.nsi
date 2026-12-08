; Actualizador liviano de MIAU Planner.
; Reemplaza solo el código de la app (resources\app.asar) en la instalación existente:
; no toca los datos (%APPDATA%\MiauPlanner) ni vuelve a copiar Electron.
; Se genera con: npm run dist:update  (ver scripts/build-update.cjs)

Unicode true
SetCompressor /SOLID lzma
RequestExecutionLevel user

!include "MUI2.nsh"
!include "LogicLib.nsh"

; Definidos desde la línea de comandos: VERSION, ASAR, ICON, SIDEBAR, OUTFILE
!define PRODUCT "MIAU Planner"
!define EXE "MIAU Planner.exe"
!define APP_GUID "46784caa-502f-53f3-8b16-d7ba7b2ee11f"
!define INSTALL_KEY "Software\${APP_GUID}"
!define UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_GUID}"

Name "${PRODUCT} ${VERSION}"
Caption "Actualizar ${PRODUCT} a la versión ${VERSION}"
OutFile "${OUTFILE}"
BrandingText "MIAU Estudio Creativo"
ShowInstDetails nevershow

VIProductVersion "${VERSION}.0"
VIAddVersionKey /LANG=3082 "ProductName" "${PRODUCT}"
VIAddVersionKey /LANG=3082 "CompanyName" "MIAU Estudio Creativo"
VIAddVersionKey /LANG=3082 "FileDescription" "Actualización de ${PRODUCT}"
VIAddVersionKey /LANG=3082 "FileVersion" "${VERSION}"
VIAddVersionKey /LANG=3082 "ProductVersion" "${VERSION}"
VIAddVersionKey /LANG=3082 "LegalCopyright" "© MIAU Estudio Creativo"

!define MUI_ICON "${ICON}"
!define MUI_WELCOMEFINISHPAGE_BITMAP "${SIDEBAR}"
!define MUI_ABORTWARNING

!define MUI_WELCOMEPAGE_TITLE "Actualizar ${PRODUCT}"
!define MUI_WELCOMEPAGE_TEXT "Se va a actualizar ${PRODUCT} a la versión ${VERSION}.$\r$\n$\r$\nTus clientes, publicaciones, medios y ajustes se mantienen intactos.$\r$\n$\r$\nSi la app está abierta se va a cerrar sola durante la actualización.$\r$\n$\r$\nHacé clic en Siguiente para actualizar."
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_TITLE "¡Listo!"
!define MUI_FINISHPAGE_TEXT "${PRODUCT} quedó actualizado a la versión ${VERSION}."
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "Abrir ${PRODUCT}"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_LANGUAGE "Spanish"

Function .onInit
  ; Ubicación de la instalación hecha con el instalador completo (por usuario o para todos)
  ReadRegStr $INSTDIR HKCU "${INSTALL_KEY}" InstallLocation
  ${If} $INSTDIR == ""
    ReadRegStr $INSTDIR HKLM "${INSTALL_KEY}" InstallLocation
  ${EndIf}
  ${If} $INSTDIR == ""
    StrCpy $INSTDIR "$LOCALAPPDATA\Programs\${PRODUCT}"
  ${EndIf}
  ${IfNot} ${FileExists} "$INSTDIR\${EXE}"
    MessageBox MB_ICONEXCLAMATION "No encontré ${PRODUCT} instalado en esta computadora.$\r$\n$\r$\nInstalalo primero con el instalador completo (MIAU-Planner-Setup) y después usá esta actualización."
    Abort
  ${EndIf}
FunctionEnd

Section "Actualizar"
  DetailPrint "Cerrando ${PRODUCT}…"
  ; Primero se le pide que cierre; si sigue abierta (por ejemplo, en la bandeja) se la cierra
  nsExec::Exec 'taskkill /IM "${EXE}"'
  Pop $0
  Sleep 1500
  nsExec::Exec 'taskkill /F /T /IM "${EXE}"'
  Pop $0
  Sleep 1200

  DetailPrint "Actualizando archivos…"
  SetOutPath "$INSTDIR\resources"
  ClearErrors
  Delete "$INSTDIR\resources\app.asar.anterior"
  Rename "$INSTDIR\resources\app.asar" "$INSTDIR\resources\app.asar.anterior"
  ${If} ${Errors}
    MessageBox MB_ICONSTOP "No se pudo actualizar: ${PRODUCT} sigue abierto o la carpeta está protegida.$\r$\n$\r$\nCerrá la app (también desde el ícono junto al reloj) y volvé a ejecutar la actualización. Si la instalaste para todos los usuarios, hacé clic derecho en este archivo → Ejecutar como administrador."
    Abort
  ${EndIf}
  File "/oname=app.asar" "${ASAR}"
  ${If} ${Errors}
    ; Si algo falla se vuelve a la versión anterior
    Delete "$INSTDIR\resources\app.asar"
    Rename "$INSTDIR\resources\app.asar.anterior" "$INSTDIR\resources\app.asar"
    MessageBox MB_ICONSTOP "No se pudo copiar la actualización. ${PRODUCT} quedó como estaba."
    Abort
  ${EndIf}
  Delete "$INSTDIR\resources\app.asar.anterior"

  ; Versión que muestra Windows en "Aplicaciones instaladas"
  ReadRegStr $0 HKCU "${UNINSTALL_KEY}" "DisplayVersion"
  ${If} $0 != ""
    WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayVersion" "${VERSION}"
  ${EndIf}
  ClearErrors
  ReadRegStr $0 HKLM "${UNINSTALL_KEY}" "DisplayVersion"
  ${If} $0 != ""
    WriteRegStr HKLM "${UNINSTALL_KEY}" "DisplayVersion" "${VERSION}"
  ${EndIf}
  ClearErrors
  DetailPrint "Listo."
SectionEnd
