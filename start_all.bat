@echo off
setlocal EnableExtensions
chcp 65001 >nul
title NexaLearn AI Platform - Khoi Dong Toan Bo He Thong

set "ROOT_DIR=%~dp0"
if "%ROOT_DIR:~-1%"=="\" set "ROOT_DIR=%ROOT_DIR:~0,-1%"

set "PY_EXE=%ROOT_DIR%\backend\venv\Scripts\python.exe"
if not exist "%PY_EXE%" set "PY_EXE=python"

echo =====================================================================
echo      NEXALEARN AI PLATFORM - 1 CLICK KHOI DONG TOAN BO HE THONG
echo =====================================================================
echo.

call :start_mysql
call :start_backend
call :start_frontend
call :start_n8n
call :start_tunnel

echo.
echo [*] Dang cho Backend (8000) va Frontend (5173) san sang...
call :wait_port 8000 15
call :wait_port 5173 15

echo.
echo =====================================================================
echo   HE THONG NEXALEARN AI PLATFORM DA SAN SANG HOAT DONG!
echo ---------------------------------------------------------------------
echo   - Trang Web Hoc Vien:   http://localhost:5173
echo   - Backend FastAPI:      http://127.0.0.1:8000
echo   - Swagger API Docs:     http://127.0.0.1:8000/docs
echo   - MySQL Database:       127.0.0.1:3306 (ai_agent_platform)
echo   - n8n Automation Hub:   http://localhost:5888
echo   - SePay Webhook:        https://modern-cat-88.loca.lt/api/v1/payment/sepay/webhook
echo =====================================================================
echo.
echo [*] Dang mo trinh duyet tai http://localhost:5173 ...
start "" "http://localhost:5173"
echo.
echo Nhan phim bat ky de dong cua so khoi dong nay (cac dich vu van tiep tuc chay)...
pause >nul
exit /b 0

:: =====================================================================
:: 1. MYSQL DATABASE (XAMPP - PORT 3306)
:: =====================================================================
:start_mysql
echo [*] 1/5. Kiem tra co so du lieu MySQL (Port 3306)...
netstat -ano 2>NUL | findstr /R /C:":3306 .*LISTENING" >NUL
if "%ERRORLEVEL%"=="0" (
    echo     [+] MySQL dang chay san tren cong 3306.
    exit /b 0
)
if not exist "C:\xampp\mysql\bin\mysqld.exe" (
    echo     [!] Khong tim thay C:\xampp\mysql\bin\mysqld.exe - bo qua buoc nay.
    exit /b 0
)
echo     [*] Dang khoi dong MySQL daemon (XAMPP)...
start "NexaLearn MySQL - Port 3306" /MIN cmd /c "cd /d C:\xampp && mysql\bin\mysqld.exe --defaults-file=mysql\bin\my.ini --standalone"
call :wait_port 3306 15
netstat -ano 2>NUL | findstr /R /C:":3306 .*LISTENING" >NUL
if "%ERRORLEVEL%"=="0" (
    echo     [+] MySQL da san sang tren cong 3306.
) else (
    echo     [!] Canh bao: MySQL khoi dong cham, vui long kiem tra XAMPP!
)
exit /b 0

:: =====================================================================
:: 2. BACKEND FASTAPI (PORT 8000)
:: =====================================================================
:start_backend
echo.
echo [*] 2/5. Kiem tra FastAPI Backend (Port 8000)...
netstat -ano 2>NUL | findstr /R /C:":8000 .*LISTENING" >NUL
if "%ERRORLEVEL%"=="0" (
    echo     [+] FastAPI Backend dang chay san tren cong 8000.
    exit /b 0
)
echo     [*] Dang khoi dong FastAPI Backend (Uvicorn + Reload ./app)...
start "NexaLearn Backend - Port 8000" cmd /k "chcp 65001 >nul && cd /d "%ROOT_DIR%\backend" && "%PY_EXE%" -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload --reload-dir app --no-access-log"
echo     [+] Da mo cua so FastAPI Backend (Port 8000).
exit /b 0

:: =====================================================================
:: 3. FRONTEND REACT VITE (PORT 5173)
:: =====================================================================
:start_frontend
echo.
echo [*] 3/5. Kiem tra React Vite Frontend (Port 5173)...
netstat -ano 2>NUL | findstr /R /C:":5173 .*LISTENING" >NUL
if "%ERRORLEVEL%"=="0" (
    echo     [+] Frontend React Vite dang chay san tren cong 5173.
    exit /b 0
)
echo     [*] Dang khoi dong React Vite Frontend (SWC Engine)...
start "NexaLearn Frontend - Port 5173" cmd /k "chcp 65001 >nul && cd /d "%ROOT_DIR%\frontend" && npm run dev"
echo     [+] Da mo cua so Frontend React (Port 5173).
exit /b 0

:: =====================================================================
:: 4. N8N AUTOMATION SERVER (PORT 5888 - CHAY NEN KHONG CHAN WEB)
:: =====================================================================
:start_n8n
echo.
echo [*] 4/5. Kiem tra n8n Automation Server (Port 5888)...
netstat -ano 2>NUL | findstr /R /C:":5888 .*LISTENING" >NUL
if "%ERRORLEVEL%"=="0" (
    echo     [+] n8n Server dang chay san tren cong 5888.
    exit /b 0
)
if exist "%USERPROFILE%\.n8n\database.sqlite" (
    if exist "%ROOT_DIR%\backend\n8n\import_workflows.py" (
        echo     [*] Dong bo 3 workflow NexaLearn vao n8n...
        "%PY_EXE%" "%ROOT_DIR%\backend\n8n\import_workflows.py" >NUL 2>&1
    )
)
set "N8N_PORT=5888"
set "N8N_HOST=0.0.0.0"
set "N8N_DIAGNOSTICS_ENABLED=false"
set "N8N_VERSION_NOTIFICATIONS_ENABLED=false"
if exist "%USERPROFILE%\.nexalearn\secrets.env" (
    for /f "usebackq tokens=1,* delims==" %%A in ("%USERPROFILE%\.nexalearn\secrets.env") do (
        if /I "%%A"=="N8N_WEBHOOK_SECRET" set "N8N_WEBHOOK_SECRET=%%B"
    )
)

set "N8N_BIN="
where n8n >NUL 2>&1
if "%ERRORLEVEL%"=="0" set "N8N_BIN=n8n"

if not defined N8N_BIN (
    for /d %%D in ("%LOCALAPPDATA%\npm-cache\_npx\*") do (
        if exist "%%D\node_modules\.bin\n8n.cmd" (
            if exist "%%D\node_modules\@atom8n\n8n\package.json" (
                set "N8N_BIN=%%D\node_modules\.bin\n8n.cmd"
            )
        )
    )
)

if defined N8N_BIN (
    echo     [*] Dang khoi dong n8n tu ban cai dat cuc bo - nhanh...
    start "NexaLearn n8n - Port 5888" /MIN cmd /k "chcp 65001 >nul && call "%N8N_BIN%""
) else (
    echo     [*] Dang khoi dong n8n qua npx o cua so nen - Web khong can cho...
    start "NexaLearn n8n - Port 5888" /MIN cmd /k "chcp 65001 >nul && npx -y @atom8n/n8n@2.5.7"
)
echo     [+] Da kich hoat cua so n8n (Port 5888).
exit /b 0

:: =====================================================================
:: 5. SEPAY WEBHOOK TUNNEL (LOCALTUNNEL - PORT 8000)
:: =====================================================================
:start_tunnel
echo.
echo [*] 5/5. Khoi dong SePay Webhook Tunnel (modern-cat-88)...
tasklist /FI "WINDOWTITLE eq SePay Webhook Tunnel*" 2>NUL | find /I "cmd.exe" >NUL
if "%ERRORLEVEL%"=="0" (
    echo     [+] SePay Webhook Tunnel dang chay san.
    exit /b 0
)
set "LT_BIN="
for /d %%D in ("%LOCALAPPDATA%\npm-cache\_npx\*") do (
    if exist "%%D\node_modules\.bin\lt.cmd" set "LT_BIN=%%D\node_modules\.bin\lt.cmd"
)
if defined LT_BIN (
    start "SePay Webhook Tunnel - modern-cat-88" /MIN cmd /k "chcp 65001 >nul && call "%LT_BIN%" --port 8000 --subdomain modern-cat-88"
) else (
    start "SePay Webhook Tunnel - modern-cat-88" /MIN cmd /k "chcp 65001 >nul && npx --yes localtunnel --port 8000 --subdomain modern-cat-88"
)
echo     [+] Da khoi dong SePay Webhook Tunnel.
exit /b 0

:: =====================================================================
:: HAM PHU: CHO CONG TCP MO (TOI DA N GIAY)
:: =====================================================================
:wait_port
set "TARGET_PORT=%~1"
set "MAX_SEC=%~2"
set /a "ELAPSED=0"
:wait_port_loop
netstat -ano 2>NUL | findstr /R /C:":%TARGET_PORT% .*LISTENING" >NUL
if "%ERRORLEVEL%"=="0" exit /b 0
if %ELAPSED% GEQ %MAX_SEC% exit /b 1
ping -n 2 127.0.0.1 >nul
set /a "ELAPSED+=1"
goto :wait_port_loop
