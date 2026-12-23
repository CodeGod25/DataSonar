; Inno Setup 6 script for the DataSonar local installer.
; Build it with ..\build-installer.ps1 after running package-datasonar.ps1.
; The output is an unsigned installer unless SIGN_CERT_PFX is set.

#ifndef StageDir
  #define StageDir "..\dist\DataSonar-Local"
#endif

; Public builds use an empty suffix. Private builds (-WithEnv) add -private.
#ifndef OutputSuffix
  #define OutputSuffix ""
#endif

#define MyAppName "DataSonar"
#define MyAppVersion "1.0.4"
#define MyAppPublisher "DataSonar"

[Setup]
AppId={{8F1A6E1B-4B7A-4D55-9C6A-0D9E5B44C1AA}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher={#MyAppPublisher}
; Install per user, so no administrator rights are needed.
DefaultDirName={localappdata}\Programs\DataSonar
DefaultGroupName=DataSonar
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
OutputDir=..\dist
OutputBaseFilename=DataSonar-Setup-{#MyAppVersion}{#OutputSuffix}
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "Create a desktop shortcut"; GroupDescription: "Additional icons:"

[Files]
Source: "{#StageDir}\*"; DestDir: "{app}"; Flags: recursesubdirs createallsubdirs ignoreversion

[Icons]
Name: "{group}\Start DataSonar"; Filename: "{app}\Start-DataSonar.cmd"; WorkingDir: "{app}"
Name: "{group}\Stop DataSonar"; Filename: "{app}\Stop-DataSonar.cmd"; WorkingDir: "{app}"
Name: "{userdesktop}\DataSonar"; Filename: "{app}\Start-DataSonar.cmd"; WorkingDir: "{app}"; Tasks: desktopicon

[Run]
Filename: "{app}\Start-DataSonar.cmd"; Description: "Start DataSonar after setup"; Flags: postinstall shellexec skipifsilent nowait
