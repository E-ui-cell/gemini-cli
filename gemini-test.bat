@echo off
setlocal EnableDelayedExpansion

rem Run this file from C:\Portable\pi-win7 or from the gemini-cli-test source root.
set "SCRIPT_DIR=%~dp0"
set "PI_ROOT=%SCRIPT_DIR%"
set "SOURCE_ROOT=%SCRIPT_DIR%"
set "TRAILING=%SCRIPT_DIR:~-1%"
if /i "%TRAILING%"=="\" set "SCRIPT_DIR=%SCRIPT_DIR:~0,-1%"

if exist "%SCRIPT_DIR%\gemini-cli-test\package.json" (
  set "SOURCE_ROOT=%SCRIPT_DIR%\gemini-cli-test"
  set "PI_ROOT=%SCRIPT_DIR%"
)
if exist "%SCRIPT_DIR%\gemini-cli-test-source\package.json" (
  set "SOURCE_ROOT=%SCRIPT_DIR%\gemini-cli-test-source"
  set "PI_ROOT=%SCRIPT_DIR%"
)
if exist "%SCRIPT_DIR%\package.json" if exist "%SCRIPT_DIR%\..\node\node.exe" (
  set "SOURCE_ROOT=%SCRIPT_DIR%"
  set "PI_ROOT=%SCRIPT_DIR%\.."
)
if exist "%SCRIPT_DIR%\..\node\node.exe" set "PI_ROOT=%SCRIPT_DIR%\.."
if exist "%SCRIPT_DIR%\bundle\gemini.js" set "SOURCE_ROOT=%SCRIPT_DIR%"

for %%I in ("%PI_ROOT%") do set "PI_ROOT=%%~fI"
for %%I in ("%SOURCE_ROOT%") do set "SOURCE_ROOT=%%~fI"
set "NODE_EXE=%PI_ROOT%\node\node.exe"
if not exist "%NODE_EXE%" set "NODE_EXE=%PI_ROOT%\node.exe"

set "SHIM_DIR=%SOURCE_ROOT%\scripts\win7\package"
if not exist "%SHIM_DIR%\win7-tty-width.cjs" set "SHIM_DIR=%SCRIPT_DIR%"
if not exist "%SHIM_DIR%\win7-tty-width.cjs" set "SHIM_DIR=%PI_ROOT%"

if not exist "%NODE_EXE%" (
  echo [ERROR] Pi-win7 Node not found.
  echo Expected: %PI_ROOT%\node\node.exe
  exit /b 1
)
if not exist "%SOURCE_ROOT%\bundle\gemini.js" if not exist "%SOURCE_ROOT%\package.json" (
  echo [ERROR] Gemini CLI source not found.
  echo Expected package.json or bundle\gemini.js in: %SOURCE_ROOT%
  exit /b 1
)

rem Prefer installed tools through PATH. Node and the source runner are added
rem explicitly; no bundled ripgrep or Git copy is required for this smoke test.
set "PATH=%PI_ROOT%\node;%SOURCE_ROOT%\node_modules\.bin;%PATH%"
set "GEMINI_CLI_WIN7=1"
set "GEMINI_PTY_INFO=child_process"
set "GEMINI_FORCE_FILE_STORAGE=true"
set "GEMINI_CLI_SHELL=bash"

rem Find an installed Git for Windows root and set it for the shell resolver.
set "GIT_ROOT="
for /f "delims=" %%I in ('where git.exe 2^>nul') do if not defined GIT_ROOT set "GIT_ROOT=%%~dpI"
if defined GIT_ROOT (
  for %%I in ("%GIT_ROOT%\..") do set "GIT_ROOT=%%~fI"
  set "GEMINI_CLI_GIT_INSTALL_ROOT=%GIT_ROOT%"
)
if not defined GIT_ROOT (
  for %%D in (
    "C:\Portable\PortableGit"
    "C:\Portable\Git"
    "C:\Program Files\Git"
    "C:\Program Files (x86)\Git"
  ) do if exist "%%~D\usr\bin\bash.exe" (
    set "GIT_ROOT=%%~fD"
    set "GEMINI_CLI_GIT_INSTALL_ROOT=!GIT_ROOT!"
  )
)

set "NEED_BUILD=0"
if not exist "%SOURCE_ROOT%\bundle\gemini.js" set "NEED_BUILD=1"
if "%GEMINI_TEST_REBUILD%"=="1" set "NEED_BUILD=1"

if "%NEED_BUILD%"=="1" (
  if not exist "%SOURCE_ROOT%\package.json" (
    echo [ERROR] Cannot build because package.json is missing from %SOURCE_ROOT%
    exit /b 1
  )
  echo [BUILD] Installing locked dependencies and building the CLI bundle...
  cd /d "%SOURCE_ROOT%"

  set "NPM_CMD=%PI_ROOT%\node\npm.cmd"
  if exist "%NPM_CMD%" (
    "%NPM_CMD%" ci --ignore-scripts --no-audit --no-fund
    if errorlevel 1 exit /b !ERRORLEVEL!
    "%NPM_CMD%" run bundle
  ) else (
    set "NPM_CLI=%PI_ROOT%\node\node_modules\npm\bin\npm-cli.js"
    if not exist "!NPM_CLI!" set "NPM_CLI=%PI_ROOT%\node\npm-cli.js"
    "%NODE_EXE%" "!NPM_CLI!" ci --ignore-scripts --no-audit --no-fund
    if errorlevel 1 exit /b !ERRORLEVEL!
    "%NODE_EXE%" "!NPM_CLI!" run bundle
  )
  if errorlevel 1 exit /b !ERRORLEVEL!
)

if not exist "%SOURCE_ROOT%\bundle\gemini.js" (
  echo [ERROR] Gemini bundle build did not produce bundle\gemini.js
  exit /b 1
)

echo [INFO] Node: %NODE_EXE%
"%NODE_EXE%" --version
echo [INFO] Source: %SOURCE_ROOT%
echo [INFO] Bundle: %SOURCE_ROOT%\bundle\gemini.js

if defined GEMINI_CLI_GIT_INSTALL_ROOT (
  echo [INFO] Git root: %GEMINI_CLI_GIT_INSTALL_ROOT%
)
where git.exe
where gh.exe
where rg.exe

cd /d "%SOURCE_ROOT%"
"%NODE_EXE%" --require "%SHIM_DIR%\win7-tty-width.cjs" --require "%SHIM_DIR%\win7-ansi16.cjs" "%SOURCE_ROOT%\bundle\gemini.js" %*
exit /b %ERRORLEVEL%
