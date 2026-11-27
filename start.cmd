@echo off
setlocal
cd /d "%~dp0"
if not exist "dist\index.html" (
  echo Build the app first. See README.md.
  pause
  exit /b 1
)
where node >nul 2>&1
if not errorlevel 1 (
  node scripts/preview.mjs
  pause
  exit /b
)
for /f "delims=" %%N in ('powershell -NoProfile -Command "foreach ($p in (Get-AppxPackage OpenAI.CodexPrimaryRuntime*)) {Join-Path $p.InstallLocation 'dependencies\node\bin\node.exe'}"') do (
  if exist "%%N" (
    "%%N" scripts/preview.mjs
    pause
    exit /b
  )
)
echo Install Node.js 24 LTS, then double-click start.cmd.
pause
