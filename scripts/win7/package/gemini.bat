@echo off
setlocal
set "ROOT=%~dp0"
if not exist "%ROOT%node\node.exe" (
  echo [ERROR] missing node\node.exe -- unzip the whole package.
  exit /b 1
)
if not exist "%ROOT%gemini\bundle\gemini.js" (
  echo [ERROR] missing gemini\bundle\gemini.js -- unzip the whole package.
  exit /b 1
)

set "PATH=%ROOT%node;%ROOT%git\cmd;%ROOT%git\usr\bin;%ROOT%agent\bin;%PATH%"
set "GEMINI_CLI_WIN7=1"
set "GEMINI_PTY_INFO=child_process"
set "GEMINI_FORCE_FILE_STORAGE=true"
if not defined GEMINI_CLI_HOME (
  if not exist "%ROOT%agent" mkdir "%ROOT%agent"
  set "GEMINI_CLI_HOME=%ROOT%agent"
)

rem The old console cannot provide mintty's input and rendering behavior.
rem Keep it as an explicit fallback, and use it automatically if mintty fails.
if defined GEMINI_CLI_WIN7_CONSOLE goto console
if "%~1"=="" (
  if exist "%ROOT%git\usr\bin\mintty.exe" (
    if not defined TERM (
      echo [mintty] opening Gemini CLI in mintty
      "%ROOT%node\node.exe" "%ROOT%win7-mintty-launch.cjs" "%ROOT%gemini\bundle\gemini.js" %*
      if errorlevel 1 echo [hint] mintty did not start Gemini CLI; using the console instead.
      if not errorlevel 1 exit /b 0
      goto console
    )
  )
)

:console
set "GEMINI_CLI_WIN7_CONSOLE=1"
"%ROOT%node\node.exe" --require "%ROOT%win7-tty-width.cjs" --require "%ROOT%win7-ansi16.cjs" --require "%ROOT%win7-mintty-tty.cjs" "%ROOT%gemini\bundle\gemini.js" %*
exit /b %ERRORLEVEL%
