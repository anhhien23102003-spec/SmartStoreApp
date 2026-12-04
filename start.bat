@echo off
title Smart Store PRO - Khoi dong he thong
color 0B
echo ========================================================
echo    SMART STORE PRO - KHOI DONG TOAN BO HE THONG
echo ========================================================
echo.

if not exist "backend\node_modules" echo [1/4] Dang cai dat thu vien Backend...
if not exist "backend\node_modules" call npm --prefix backend install

if not exist "frontend\node_modules" echo [2/4] Dang cai dat thu vien Frontend...
if not exist "frontend\node_modules" call npm --prefix frontend install

if not exist "backend\.env" if exist "backend\.env.example" copy "backend\.env.example" "backend\.env" >nul

echo [3/4] Dang mo Backend Server and Web Dashboard (Port 5000)...
start "SmartStore Backend (Port 5000)" cmd /k "cd /d %~dp0backend && node server.js"

timeout /t 2 /nobreak >nul
start "" http://localhost:5000

echo [4/4] Dang mo Frontend Expo Metro Bundler (Port 8081)...
start "SmartStore Frontend (Expo Go)" cmd /k "cd /d %~dp0frontend && npx expo start"

echo.
echo ========================================================
echo  HOAN TAT!
echo  - Web Dashboard : http://localhost:5000
echo  - Expo Go App   : Quet ma QR o cua so SmartStore Frontend
echo  - Tai khoan demo: admin / admin123  hoac  staff01 / 123456
echo ========================================================
pause
