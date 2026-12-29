# Package verification; validate the intended PowerShell version on the target.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

function Check-File([string]$path) {
  if (-not (Test-Path -LiteralPath $path)) {
    throw "Missing package file: $path"
  }
}

function Invoke-VersionCheck([string]$path) {
  & $path --version
  if ($LASTEXITCODE -ne 0) {
    throw "Command failed with exit code ${LASTEXITCODE}: $path --version"
  }
}

Check-File (Join-Path $root 'node\node.exe')
Check-File (Join-Path $root 'git\cmd\git.exe')
Check-File (Join-Path $root 'git\usr\bin\bash.exe')
Check-File (Join-Path $root 'git\usr\bin\mintty.exe')
Check-File (Join-Path $root 'git\usr\bin\stty.exe')
Check-File (Join-Path $root 'agent\bin\rg.exe')
Check-File (Join-Path $root 'agent\.gemini\settings.json')
Check-File (Join-Path $root 'gemini\bundle\vendor\ripgrep\rg-win32-x64.exe')
Check-File (Join-Path $root 'package.json')
Check-File (Join-Path $root 'SOURCES.txt')
Check-File (Join-Path $root 'CHECKSUMS.txt')
Check-File (Join-Path $root 'README.txt')
Check-File (Join-Path $root 'NODE-LICENSE.txt')
Check-File (Join-Path $root 'PI-WIN7-LICENSE.txt')
Check-File (Join-Path $root 'gemini\bundle\gemini.js')
Check-File (Join-Path $root 'win7-mintty-tty.cjs')
Check-File (Join-Path $root 'win7-mintty-launch.cjs')
Check-File (Join-Path $root 'win7-mintty-probe.cjs')
Check-File (Join-Path $root 'win7-tty-width.cjs')
Check-File (Join-Path $root 'win7-ansi16.cjs')

Invoke-VersionCheck (Join-Path $root 'node\node.exe')
Invoke-VersionCheck (Join-Path $root 'git\cmd\git.exe')
Invoke-VersionCheck (Join-Path $root 'agent\bin\rg.exe')
Invoke-VersionCheck (Join-Path $root 'gemini.bat')

Write-Host 'Package files and command-line startup verified. Test the interactive TUI manually on Windows 7.'
