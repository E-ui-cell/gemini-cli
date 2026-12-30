# Experimental Windows 7 package

This directory contains the compatibility launcher and a reproducible portable
package builder for Gemini CLI on Windows 7 SP1 x64. It is not an officially
supported Google release.

## Build

Requirements on the build machine: Node.js, npm, curl, `sha256sum`, and either
7-Zip (`7z`) or the npm `7zip-bin` package installed by `npm ci`.

```bash
./scripts/win7/build-package.sh
```

The output is written to `.artifacts/gemini-cli-win7-x64/` and
`.artifacts/gemini-cli-win7-x64.zip`. The builder downloads and hash-checks
these pinned components. Provenance status as of 2026-12-29:

- DeftKing `nodejs-win7` v22.24.0 (community Node runtime): the archive digest
  comes from GitHub release metadata; the archive was not downloaded or
  independently re-hashed here.
- PortableGit v2.46.2 (bash, stty, and mintty): the recorded archive hash
  matches the publisher's release notes; the archive was not downloaded or
  independently re-hashed here.
- ripgrep 14.1.0: the recorded archive hash matches the publisher's `.sha256`
  release asset; the archive was not downloaded or independently re-hashed here.

None of these metadata checks establishes target-machine compatibility.

Use `--skip-build` with an existing `bundle/` directory, or `--skip-zip` for an
unpacked directory only. Generated packages and downloaded archives are ignored
by Git.

The builder refuses to stage a bundle containing symbolic links. The bundle
asset copier materializes source links so the package does not retain absolute
paths from the build checkout. `CHECKSUMS.txt` covers the runtime, Git, ripgrep,
launcher, verifier, license, and compatibility-shim files. After staging, run:

```bash
node scripts/win7/check-package.mjs .artifacts/gemini-cli-win7-x64
```

The checker validates the manifest and required files, rejects path traversal,
unexpected native bundle binaries, and bundle symlinks. These are static host
checks; they do not replace PE import review or execution on Windows 7.

## Target-machine checks

Run the verifier with the intended PowerShell version and the target's approved
execution policy. PowerShell 2.0 compatibility has not been verified:

```powershell
powershell -File .\verify.ps1
```

Then run `gemini.bat` interactively. The verification script checks files and
non-interactive startup; it does not validate SP1 updates or Git/TLS
configuration. Only a real Windows 7 machine can validate the TUI, Ink/ANSI
rendering, mintty input, mouse behavior, resize, and console rendering.

## Compatibility boundaries

- No ConPTY/node-pty: shell commands use `child_process`.
- No native keytar: credentials use the encrypted file fallback.
- Full-process and per-tool sandboxing are disabled in the portable settings by
  default. Enable them only after target validation; this does not remove Node
  from the CLI.
- No automatic self-update: rebuild the frozen package for updates.
- mintty is the default interactive terminal; the old console is a fallback.
- The old console is a limited fallback; ANSI colour, mouse, modified-key, and
  scrolling behavior require real Windows 7 validation.
- Native `.node` modules are intentionally excluded from the portable bundle.
- A host bundle inventory found no standalone native executable/library files,
  but dynamic native loaders, embedded WASM payloads, and third-party
  clipboard/PowerShell paths still require staged-package review. No clipboard
  or other external executable is claimed to work on Windows 7 without target
  validation.

### Credential fallback boundary

The encrypted file fallback is not an OS keychain or DPAPI substitute. Its AES
key is derived from the hostname, username, and a hardcoded application value,
so it does not provide the same protection against someone who can read the
credentials file. Do not assume the requested file mode creates Windows ACL
isolation. Use an isolated account and protect the profile and credential file;
restricted and non-ASCII account behavior still requires target testing.

The Node runtime is a community build. Its license and third-party notices are
included as `NODE-LICENSE.txt` in the package. PortableGit and ripgrep retain
their own licenses. The terminal compatibility approach is adapted from
[misakano7545/pi-win7](https://github.com/misakano7545/pi-win7) (MIT); its
notice is included as `PI-WIN7-LICENSE.txt`.
