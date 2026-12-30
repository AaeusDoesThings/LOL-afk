#define Docs GetEnv("USERPROFILE") + "\Documents"

[Setup]
AppName=PlayRemoteQ
AppVersion=1.0
DefaultDirName={localappdata}\Programs\PlayRemoteQ
PrivilegesRequired=lowest
OutputDir={#Docs}
OutputBaseFilename=PlayRemoteQ-Setup

[Files]
Source: "{#Docs}\play-remote-q\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion

[Icons]
Name: "{userdesktop}\PlayRemoteQ"; Filename: "powershell.exe"; Parameters: "-ExecutionPolicy Bypass -WindowStyle Hidden -File ""{app}\start-lol-afk.ps1"""; WorkingDir: "{app}"