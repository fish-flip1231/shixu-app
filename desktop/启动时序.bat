@echo off
chcp 65001 >nul
setlocal
set "ROOT=%~dp0"
set "APPURL=file:///%ROOT:\=/%app/index.html"
set "PROFILE=%ROOT%edge-profile"
set "EDGE=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not exist "%EDGE%" set "EDGE=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
if exist "%EDGE%" (
  start "" "%EDGE%" --app="%APPURL%" --window-size=1180,820 --user-data-dir="%PROFILE%" --no-first-run --no-default-browser-check --allow-file-access-from-files
  exit /b
)
set "CHROME=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" set "CHROME=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if exist "%CHROME%" (
  start "" "%CHROME%" --app="%APPURL%" --window-size=1180,820 --user-data-dir="%PROFILE%" --no-first-run --no-default-browser-check --allow-file-access-from-files
  exit /b
)
start "" "%ROOT%app\index.html"
