@echo off
title Smart Store PRO - Khoi dong he thong
color 0B
echo ========================================================
echo    SMART STORE PRO - KHOI DONG TOAN BO HE THONG
echo ========================================================
echo.

if not exist "SmartStoreServer\node_modules" (
  echo [1/4] Dang cai dat thu vien Backend...
  call npm --prefix SmartStoreServer install
)

if not exist "SmartStoreApp\node_modules" (
  echo [2/4] Dang cai dat thu vien Mobile App...
  call npm --prefix SmartStoreApp install
)

if not exist "SmartStoreServer\.env" (
  if exist "SmartStoreServer\.env.example" (
    copy "SmartStoreServer\.env.example" "SmartStoreServer\.env" >nul
  )
)

echo [3/4] Dang mo Backend Server & Web Dashboard (Port 5000)...
start "SmartStoreServer (Port 5000)" cmd /k "cd /d %~dp0SmartStoreServer && node server.js"

timeout /t 2 /nobreak >nul
start "" http://localhost:5000

echo [4/4] Dang mo Expo Metro Bundler cho App Mobile (Port 8081)...
start "SmartStoreApp (Expo Go)" cmd /k "cd /d %~dp0SmartStoreApp && npx expo start"

echo.
echo ========================================================
echo  HOAN TAT!
echo  - Web Dashboard : http://localhost:5000
echo  - Expo Go App   : Quet ma QR o cua so SmartStoreApp
echo  - Tai khoan demo: admin / admin123  hoac  staff01 / 123456
echo ========================================================
pause
