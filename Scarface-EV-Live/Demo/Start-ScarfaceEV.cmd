@echo off
setlocal
set "page=%~dp0ScarfaceEV.html"
for %%E in ("%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" "%LocalAppData%\Microsoft\Edge\Application\msedge.exe") do (
 if exist "%%~E" (
  start "" "%%~E" --app="file:///%page:\=/%"
  exit /b
 )
)
start "" "%page%"
