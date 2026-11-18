@echo off
chcp 65001 >nul
title NexaLearn AI Platform - Khoi Dong Nhanh (Core Services)

echo =====================================================================
echo    NEXALEARN AI PLATFORM - KHOI DONG SIEU TOC (KHONG CHO N8N)
echo =====================================================================
echo.

:: 1. Khoi dong XAMPP MySQL
echo [*] 1/3. Dang khoi dong MySQL (XAMPP Port 3306)...
tasklist /FI "IMAGENAME eq mysqld.exe" 2>NUL | find /I /N "mysqld.exe">NUL
if "%ERRORLEVEL%"=="0" (
    echo     [+] MySQL da dang chay san.
) else (
    start "" /B "C:\xampp\mysql\bin\mysqld.exe" --defaults-file="C:\xampp\mysql\bin\my.ini" --standalone --console
    timeout /t 2 /nobreak >nul
    echo     [+] Da khoi dong MySQL daemon thanh cong.
)

:: 2. Khoi dong FastAPI Backend
echo.
echo [*] 2/3. Dang khoi dong FastAPI Backend (Port 8000)...
start "NexaLearn Backend - Port 8000" cmd /k "chcp 65001 >nul && cd /d "%~dp0backend" && venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload --reload-dir app --no-access-log"

:: 3. Khoi dong React Vite Frontend
echo.
echo [*] 3/3. Dang khoi dong React Vite Frontend (Port 5173)...
start "NexaLearn Frontend - Port 5173" cmd /k "chcp 65001 >nul && cd /d "%~dp0frontend" && npm run dev"

echo.
echo =====================================================================
echo  DA KHOI DONG THANH CONG CAC DICH VU COT LOI!
echo  - Frontend React:    http://localhost:5173
echo  - Backend FastAPI:   http://127.0.0.1:8000
echo  - Swagger API Doc:   http://127.0.0.1:8000/docs
echo  - MySQL Database:    127.0.0.1:3306 (ai_agent_platform)
echo.
echo  * Luu y: He thong AI Agent tu dong dung Claude/Gemini truc tiep,
echo    khong can phai cho n8n tai xong van hoat dong 100%% day du tinh nang!
echo =====================================================================
echo.
start http://localhost:5173
pause

