@echo off
rem 剪辑高手9527开源版 · 给 AI 工具用的命令（说明见同目录的 AGENTS.md）
rem   kb-agent.cmd setup --client claude-code    把剪辑高手9527开源版 接进这个 AI 工具
rem   kb-agent.cmd check                         检查连不连得上
rem   kb-agent.cmd clients / print / start / help
rem 程序本身是窗口程序，在命令提示符里直接跑看不到输出：结果写进临时文件，这里再打出来。
setlocal
chcp 65001 >nul
set "KB_OUT=%TEMP%\kb-agent-%RANDOM%%RANDOM%.txt"
start "" /wait "%~dp0ClipMaster9527Open.exe" --kb-agent %* --kb-agent-out "%KB_OUT%"
set "KB_RC=%ERRORLEVEL%"
if exist "%KB_OUT%" (
  type "%KB_OUT%"
  del "%KB_OUT%" >nul 2>&1
) else (
  echo 剪辑高手9527开源版 没有返回结果（ClipMaster9527Open.exe 在不在这个目录里？）
  set "KB_RC=1"
)
endlocal & exit /b %KB_RC%
