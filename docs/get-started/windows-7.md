---
title: Experimental Windows 7 compatibility
---

Gemini CLI's official recommended operating system is Windows 11 24H2 or newer.
The repository also contains an **experimental, community-maintained Windows 7
SP1 x64 compatibility path**. It is not an officially supported Google release,
and Windows 7 no longer receives security updates.

The patch adds safeguards for Windows NT 6.1:

- shell commands use `child_process` instead of node-pty/ConPTY (ConPTY requires
  Windows 10 1809);
- native keytar loading is skipped in favor of encrypted file credential storage
  (not an OS keychain/DPAPI equivalent; protect the profile and credential
  file);
- full-process and per-tool sandboxing are disabled in the portable settings by
  default; this does not remove Node from the CLI;
- automatic self-updates are disabled so a newer release cannot silently raise
  the runtime requirements.

For a portable installation, use the package builder in
[`scripts/win7`](../../scripts/win7/README.md). It includes a community Windows
7 Node runtime, PortableGit/mintty, a mintty launcher, and console compatibility
shims. The builder is designed to hash-check pinned components; Git and ripgrep
hash verification remains pending. The builder rejects bundle symlinks, and the
staged-package checker validates `CHECKSUMS.txt` and rejects unexpected native
bundle files. Generated packages are not committed to the repository.

```bash
./scripts/win7/build-package.sh
```

On the target machine, run `verify.ps1` from PowerShell and then start
`gemini.bat`. Interactive startup uses mintty by default. To use the old
console:

```bat
set GEMINI_CLI_WIN7_CONSOLE=1
gemini.bat
```

The old console is a limited fallback; ANSI colour, mouse, modified-key, and
scrolling behavior require target validation. Run `verify.ps1` with the intended
PowerShell version and approved execution policy; PowerShell 2.0 compatibility
has not been verified. Real Windows 7 hardware is required to validate the
interactive TUI; file and command-line checks alone do not prove compatibility.

The Node runtime is a community build from `DeftKing/nodejs-win7`, not an
official Node.js release. Its license and third-party notices are included in
the package as `NODE-LICENSE.txt`. See the package README for component
provenance and optional switches.
