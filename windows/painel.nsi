Unicode true
!include "MUI2.nsh"
!include "LogicLib.nsh"
!define APP "Me Gusta - Painel"
!define URL "https://megusta-vigia.patientpond4.chatgpt.site/painel/"
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\MeGustaVigia"
Name "${APP}"
OutFile "download\MeGusta-Instalar.exe"
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\Programs\MeGustaVigia"
SetCompressor /SOLID lzma
!define MUI_ICON "painel.ico"
!define MUI_UNICON "painel.ico"
VIProductVersion "1.0.0.0"
VIAddVersionKey "ProductName" "${APP}"
VIAddVersionKey "FileDescription" "Instalador do painel da Me Gusta Hamburgueria"
VIAddVersionKey "FileVersion" "1.0.0"
VIAddVersionKey "LegalCopyright" "Me Gusta Hamburgueria"
!define MUI_WELCOMEPAGE_TITLE "Me Gusta Hamburgueria"
!define MUI_WELCOMEPAGE_TEXT "Instale o painel da equipe para seu usuário do Windows.$\r$\n$\r$\nVocê encontrará o painel na Área de Trabalho e no menu Iniciar. Ele abre em uma janela do Edge ou Chrome e usa a conexão da loja.$\r$\n$\r$\nSe esses navegadores não estiverem disponíveis, o painel abrirá no navegador padrão."
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_FUNCTION StartPanel
!define MUI_FINISHPAGE_RUN_TEXT "Abrir o painel da equipe"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "PortugueseBR"

Function StartPanel
  ExecShell "open" "$SMPROGRAMS\${APP}.lnk"
FunctionEnd

Section
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  File "painel.ico"
  WriteINIStr "$INSTDIR\Painel.url" "InternetShortcut" "URL" "${URL}"
  StrCpy $0 "$INSTDIR\Painel.url"
  StrCpy $1 ""
  !macro FindBrowser PATH
    IfFileExists "${PATH}" 0 +4
    StrCpy $0 "${PATH}"
    StrCpy $1 "--app=${URL}"
    Goto ready
  !macroend
  !insertmacro FindBrowser "$PROGRAMFILES32\Microsoft\Edge\Application\msedge.exe"
  !insertmacro FindBrowser "$PROGRAMFILES64\Microsoft\Edge\Application\msedge.exe"
  !insertmacro FindBrowser "$PROGRAMFILES64\Google\Chrome\Application\chrome.exe"
  !insertmacro FindBrowser "$PROGRAMFILES32\Google\Chrome\Application\chrome.exe"
  !insertmacro FindBrowser "$LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
  ready:
  CreateShortcut "$SMPROGRAMS\${APP}.lnk" "$0" "$1" "$INSTDIR\painel.ico"
  CreateShortcut "$DESKTOP\${APP}.lnk" "$0" "$1" "$INSTDIR\painel.ico"
  WriteUninstaller "$INSTDIR\Desinstalar.exe"
  WriteRegStr HKCU "${KEY}" "DisplayName" "${APP}"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\painel.ico"
  WriteRegStr HKCU "${KEY}" "Publisher" "Me Gusta Hamburgueria"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "1.0.0"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\Desinstalar.exe"'
  WriteRegDWORD HKCU "${KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  Delete "$DESKTOP\${APP}.lnk"
  Delete "$SMPROGRAMS\${APP}.lnk"
  Delete "$INSTDIR\Painel.url"
  Delete "$INSTDIR\painel.ico"
  Delete "$INSTDIR\Desinstalar.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "${KEY}"
SectionEnd
