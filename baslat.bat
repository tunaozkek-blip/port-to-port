@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist package.json (
  echo Bu dosya zip icinden calistirilmis. Once zip dosyasina sag tiklayip "Tumunu ayikla" deyin,
  echo sonra ayiklanan port-to-port klasorundeki baslat.bat dosyasini calistirin.
  pause
  exit /b 1
)
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js bulunamadi. Lutfen https://nodejs.org adresinden LTS surumunu kurun, sonra bu dosyayi tekrar calistirin.
  start https://nodejs.org
  pause
  exit /b 1
)
if not exist node_modules (
  echo Gerekli paketler kuruluyor, bir kez yapilir...
  call npm install
)
start "" /min cmd /c "timeout /t 3 >nul & start http://localhost:8080"
node server.js
pause
