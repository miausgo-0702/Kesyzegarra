; Personalización del instalador NSIS de MIAU Planner
!macro customWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "Bienvenida/o a MIAU Planner"
  !define MUI_WELCOMEPAGE_TEXT "Calendario Editorial para Community Managers.$\r$\n$\r$\nCreado por MIAU Estudio Creativo$\r$\n$\r$\nEste asistente instalará MIAU Planner en tu equipo. Tus datos se guardan en %APPDATA%\MiauPlanner y se conservan entre actualizaciones.$\r$\n$\r$\nHacé clic en Siguiente para continuar."
  !insertmacro MUI_PAGE_WELCOME
!macroend


!macro customUnInstall
  ; Los datos del usuario (%APPDATA%\MiauPlanner) NO se borran al desinstalar.
  DetailPrint "Tus calendarios y medios quedan en %APPDATA%\MiauPlanner"
!macroend
