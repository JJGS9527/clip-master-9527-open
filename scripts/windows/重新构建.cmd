@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul
cd /d "%~dp0源码"
if errorlevel 1 goto fail
set "TEMP=%~dp0临时文件\本地开发"
set "TMP=%TEMP%"
set "TMPDIR=%TEMP%"
set "npm_config_cache=%~dp0临时文件\缓存\npm"
set "ELECTRON_CACHE=%~dp0临时文件\缓存\electron"
set "ELECTRON_BUILDER_CACHE=%~dp0临时文件\缓存\electron-builder"
set "ELECTRON_RUN_AS_NODE="
set "NODE_OPTIONS=--max-old-space-size=12288"
set "npm_config_fund=false"
set "npm_config_audit=false"
if not exist "%TEMP%" mkdir "%TEMP%"
if not exist "%TEMP%" goto fail
where node.exe >nul 2>&1
if errorlevel 1 goto fail
where npm.cmd >nul 2>&1
if errorlevel 1 goto fail
if not exist "node_modules\electron\dist\electron.exe" (
  call npm.cmd ci
  if errorlevel 1 goto fail
)
call npm.cmd run build:open
if errorlevel 1 goto fail
echo.
echo 已完成。
if /I not "%~1"=="--quiet" pause
exit /b 0
:fail
echo 运行未完成。请检查上方信息，并确认已安装 Node.js 24 和 npm。
if /I not "%~1"=="--quiet" pause
exit /b 1
