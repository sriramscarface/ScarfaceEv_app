@echo off
setlocal
cd /d "%~dp0..\Mobile"
where node >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 22 or later first.
  pause
  exit /b 1
)
start "Scarface EV preview" node preview.cjs
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ready=$false; for($i=0;$i -lt 40;$i++){try{$r=Invoke-WebRequest -UseBasicParsing http://localhost:5180/ -TimeoutSec 1;if($r.StatusCode -eq 200){$ready=$true;break}}catch{};Start-Sleep -Milliseconds 250};if(-not $ready){exit 1}"
if errorlevel 1 (
  echo The preview server did not become ready at http://localhost:5180.
  pause
  exit /b 1
)
start "" "http://localhost:5180"
endlocal
