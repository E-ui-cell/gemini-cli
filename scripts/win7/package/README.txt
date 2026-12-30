Gemini CLI for Windows 7 - experimental portable package
========================================================

This is a community compatibility package, not an officially supported Google
release. Windows 7 SP1 x64 is the intended target. Windows 7 no longer receives
security updates; use an isolated account and keep the machine protected where
possible.

What is included
----------------
  gemini.bat                 Interactive and non-interactive entry point
  node/                      Community Node.js 22 runtime for Windows 7
  NODE-LICENSE.txt           Node.js runtime license and third-party notices
  PI-WIN7-LICENSE.txt        MIT notice for adapted terminal compatibility code
  git/                       PortableGit: bash, stty, and mintty
  gemini/bundle/             Gemini CLI JavaScript bundle
  agent/.gemini/             Portable settings and encrypted credentials
  agent/bin/                 ripgrep executable

Start
-----
1. Unzip the complete package. Do not copy only selected files.
2. Double-click gemini.bat, or run it from cmd/PowerShell.
3. Interactive startup opens mintty by default. Sign in or configure an API key,
   then use the CLI as usual.

For non-interactive use:

    gemini.bat -p "Explain this project"
    gemini.bat --output-format json -p "List the files" > events.jsonl

To use the old console instead of mintty:

    set GEMINI_CLI_WIN7_CONSOLE=1
    gemini.bat

PowerShell:

    $env:GEMINI_CLI_WIN7_CONSOLE=1
    .\gemini.bat

The old console is a limited fallback. ANSI colour, mouse, modified-key, and
scrolling behavior have not been validated on Windows 7; do not assume modern
console support. mintty is the preferred interactive terminal. If mintty does
not start, gemini.bat falls back to the console.

Compatibility behavior
----------------------
- Uses child_process for shell commands instead of node-pty/ConPTY.
- Uses encrypted file credential storage instead of native keytar. This is not
  an OS keychain/DPAPI substitute; protect the profile and credential file and
  do not assume the requested file mode creates Windows ACL isolation.
- Disables full-process and per-tool sandboxing by default. Edit
  agent/.gemini/settings.json to opt in after Windows 7 validation. This does
  not remove Node from the CLI.
- Disables automatic self-updates so a newer release cannot silently raise the
  runtime requirements. Rebuild the package to update it.
- Loads console shims for terminal dimensions and 16-colour ANSI output.
- The mintty shim supplies TTY size/raw-mode behavior to native Windows Node.
- The mintty startup probe uses a private temporary directory and is removed
  after the handshake; a failed probe selects the console fallback.

Optional switches:
  GEMINI_CLI_WIN7_CONSOLE=1       Force the old console path
  GEMINI_CLI_WIN7_TTY_WIDTH=0     Disable the one-row/column adjustment
  GEMINI_CLI_WIN7_ANSI16=0        Disable ANSI colour downgrading
  GEMINI_CLI_WIN7_CONSOLE_SHIMS=1 Force console shims on for testing
  GEMINI_CLI_WIN7_CONSOLE_SHIMS=0 Disable automatic console shims
  GEMINI_CLI_HOME=<path>          Override the portable agent directory

Verification
------------
Run this with the intended PowerShell version on the target machine. PowerShell
2.0 compatibility has not been verified; use the target's approved execution
policy rather than bypassing it:

    powershell -File .\verify.ps1

Then start gemini.bat interactively and check typing, multiline input, mouse
scrolling, ANSI colours, resize, and the display. File/command checks do not
prove that the TUI works; real Windows 7 hardware is required for that final
check.

Build
-----
From a development checkout with Node, npm, curl, sha256sum, and either 7z or
the npm 7zip-bin package installed:

    ./scripts/win7/build-package.sh

The script writes .artifacts/gemini-cli-win7-x64 and a zip archive. Use
--skip-build when bundle/ already exists, or --skip-zip to leave only the
unpacked directory. The script SHA-256-checks downloads against recorded
values. Publisher metadata and independent archive verification are separate
steps; see SOURCES.txt in the package for component provenance and limitations.

The Node runtime is a community build from DeftKing/nodejs-win7, not an official
Node.js release. Its license and third-party notices are included in
NODE-LICENSE.txt. PortableGit and ripgrep retain their respective licenses. The
terminal compatibility approach is adapted from misakano7545/pi-win7 (MIT);
see PI-WIN7-LICENSE.txt for its copyright and permission notice.
