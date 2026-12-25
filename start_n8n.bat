@echo off
setlocal EnableExtensions
chcp 65001 >nul
title n8n Atom Server - Port 5888
echo =====================================================================
echo       KHOI DONG N8N AUTOMATION SERVER - NEXALEARN (PORT 5888)
echo =====================================================================
echo.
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

echo [*] URL Server: http://localhost:5888
if defined N8N_BIN (
    echo [*] Dang khoi dong n8n tu ban cai dat cuc bo...
    call "%N8N_BIN%"
) else (
    echo [*] Dang khoi dong n8n qua npx...
    npx -y @atom8n/n8n@2.5.7
)
pause
