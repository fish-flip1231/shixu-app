Option Explicit
Dim fso, shell, dir, edge, chrome, url, profile, cmd
Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
url = "file:///" & Replace(dir, "\", "/") & "/app/index.html"
profile = dir & "\edge-profile"
edge = shell.ExpandEnvironmentStrings("%ProgramFiles(x86)%") & "\Microsoft\Edge\Application\msedge.exe"
If Not fso.FileExists(edge) Then edge = shell.ExpandEnvironmentStrings("%ProgramFiles%") & "\Microsoft\Edge\Application\msedge.exe"
If fso.FileExists(edge) Then
  cmd = """" & edge & """ --app=""" & url & """ --window-size=1180,820 --user-data-dir=""" & profile & """ --no-first-run --no-default-browser-check --allow-file-access-from-files"
  shell.Run cmd, 1, False
  WScript.Quit
End If
chrome = shell.ExpandEnvironmentStrings("%ProgramFiles%") & "\Google\Chrome\Application\chrome.exe"
If Not fso.FileExists(chrome) Then chrome = shell.ExpandEnvironmentStrings("%ProgramFiles(x86)%") & "\Google\Chrome\Application\chrome.exe"
If fso.FileExists(chrome) Then
  cmd = """" & chrome & """ --app=""" & url & """ --window-size=1180,820 --user-data-dir=""" & profile & """ --no-first-run --no-default-browser-check --allow-file-access-from-files"
  shell.Run cmd, 1, False
  WScript.Quit
End If
shell.Run """" & dir & "\app\index.html""", 1, False
