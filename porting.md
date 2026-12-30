# Porting overview: Windows 7 and Antigravity

**Reference papers:** [`PAPERS.md`](PAPERS.md) contains the curated source and
documentation links.

**Audience:** coding agents and maintainers working on this branch. This is an
implementation handoff, not end-user documentation. See [`TODO.md`](TODO.md) for
the detailed P0/P1/P2 checklist and acceptance criteria.

## What we are doing

- Build an experimental, portable Gemini CLI for Windows 7 SP1 x64.
- Adapt Gemini CLI to use a pinned community Node.js runtime, mintty, compatible
  shell and credential fallbacks, and a frozen portable package.
- Plan Antigravity model access through an endpoint in Gemini CLI.

## What we are implementing

- Windows NT 6.1 detection and compatibility guards.
- `child_process` shell execution, encrypted file credentials, and disabled
  automatic updates in compatibility mode.
- Portable-package launchers, terminal shims, verification, provenance, and
  licenses under `scripts/win7/`.
- An Antigravity provider/endpoint plan, including a third-party protocol
  review.
- A user-configurable shell selector for auto, PowerShell, cmd, and Git Bash.
  The model cannot select the shell, and `auto` keeps the existing default.
- Antigravity account model discovery connected to the CLI picker and
  `/model set`, using the existing local token-file path without adding login or
  refresh behavior.
- Ship Windows 7 portable settings with both sandbox modes disabled and provide
  an explicit Google Search grounding toggle.
- Design native Antigravity grounding as a high-priority provider feature, with
  a safe enable/disable control and contract tests.

**Status:** the Windows 7 work is a source patch plus package scaffolding, not
an officially supported or hardware-validated release. The user has run Gemini
CLI on Pi-win7: it launched, authenticated, and answered ordinary prompts, but
GoogleSearch returned no information before the search fix. The current working
tree includes shell selection, Antigravity model-list wiring, search routing,
per-session `/thinking`, compression on the selected account model, and
clipboard image inline-data handling. The search and image behavior await target
retest; compression has host contract coverage. There is no generated Win7
package committed or staged in this checkout. Authoritative provider-contract
review, grounding behavior, and full target validation remain open. PR #1 and
follow-up PR #2 were merged; PR #2's merge commit is
`80939c648ff32b230d8cb7ca719ec9714efad52b`. Remaining gates are in `TODO.md`.

## Helium review triage

The Helium audit is useful review input, not official documentation or verified
ground truth. Its `D-01`–`D-08` and `U-01`–`U-09` themes remain triage items;
external CVE, upstream-issue, Windows KB, and platform claims must be checked
against primary sources or target tests before they become requirements. GitHub
reports PR #1 as merged in merge commit `fe10d3b` (`ceccb8a` is the PR head) and
follow-up PR #2 as merged in merge commit
`80939c648ff32b230d8cb7ca719ec9714efad52b`. See `TODO.md` F1–F8 for the detailed
dispositions.

Use three separate execution tracks:

1. **Windows 7 MVP:** verify runtime and artifact provenance, ripgrep discovery
   and trust checks, settings/environment precedence, credential threat model,
   console/PowerShell behavior, PE imports and hashes, package contents, and
   finally real Windows 7 behavior. Wine results are supplementary only.
2. **Shell routing:** a user-controlled selector is now implemented without
   changing the automatic default. The model cannot choose shells or bypass
   confirmation, parsing, sandbox, or target validation. Windows 7 shell
   compatibility and startup benchmarking remain target work; do not claim pwsh
   works there until tested.
3. **Antigravity (separate):** confirm the endpoint contract and choose a
   gateway, loopback adapter, or native provider outside the Windows 7 MVP. No
   provider or proxy implementation is authorized by this documentation update.

## Current Windows 7 state

Implemented source safeguards:

- Detect Windows NT 6.1 directly or through `GEMINI_CLI_WIN7=1`, with guarded OS
  release lookups.
- Avoid native PTY/ConPTY and use `child_process` for shell execution.
- Avoid native keytar and use encrypted file credential storage. The fallback
  derives its AES key from hostname/username and a hardcoded application value;
  it is not an OS keychain/DPAPI equivalent. Protect the profile and credential
  file, and do not assume the requested file mode creates Windows ACL isolation.
- Skip automatic update checks and update processes in compatibility mode, and
  ignore update events and delayed update messages in that mode.
- Preserve normal supervisor relaunch behavior without allowing recursive
  relaunch.
- Add explicit shell selection without changing the default: auto, PowerShell,
  cmd, or Git Bash. Git Bash can resolve from a configured Git for Windows
  install root and falls back to PATH. This is host-tested only.
- Wire the existing Antigravity account model catalog into the model picker and
  `/model set`; keep local-token authentication only, without login, refresh, or
  live-request claims.
- Provide portable-package launchers, terminal shims, verification, provenance,
  and license files under `scripts/win7/`.

Relevant entry points:

- `packages/cli/index.ts`
- `scripts/start.js`
- `scripts/win7-compatibility.js`
- `packages/core/src/utils/windows7.ts`
- `packages/cli/src/utils/windows7.ts`
- `packages/core/src/utils/getPty.ts`
- `packages/core/src/services/shellExecutionService.ts`
- `packages/core/src/services/keychainService.ts`
- `packages/cli/src/ui/utils/updateCheck.ts`
- `packages/cli/src/utils/handleAutoUpdate.ts`
- `scripts/win7/build-package.sh`

Not yet complete or proven:

- Validate restart/memory arguments on normal Windows versions and real Windows
  7; host relaunch tests pass, but target validation remains pending.
- Complete independent archive-byte verification and resolve the recorded Node
  advisory/release impact discrepancy under F1/A3. The metadata and Git LFS OID
  are recorded, but the component archives were not independently re-hashed.
- Test restricted and non-ASCII user accounts with the encrypted-file credential
  fallback on a real Windows target (B3). The host-only fallback test uses
  non-ASCII strings in a temporary path; it does not validate Windows accounts
  or profile ACLs.
- Run the package builder end to end and produce a verified archive. The builder
  now prefers system `7z` and falls back to the pinned npm `7zip-bin`; focused
  package tests passed **1 file, 16 tests**, the full script suite passed **20
  files, 246 tests**, and syntax/source checks, the core build, and bundle
  generation passed. The full builder still stops at the Node download with curl
  SSL error 35 at `release-assets.githubusercontent.com`; no package or archive
  was produced.
- Validate `verify.ps1` with the intended PowerShell version; PowerShell 2.0
  compatibility and OS/TLS prerequisites remain unverified here.
- Test interactive restart, keyboard, mouse, resize, authentication, shell, Git,
  ripgrep, credentials, and model streaming on real Windows 7 hardware.
- Verify Git and ripgrep download hashes, and audit staged PE imports and
  package contents. Wine results, if available, do not replace Windows 7 target
  tests; the pinned builder does not prove a binary works on Windows 7.

Focused host unit tests, settings/environment and shell/credential checks,
static package checks, type checks, bundling, and version smoke tests have
passed during development. The full core config suite also passed: 14 files and
511 tests. These checks do **not** establish Windows 7 compatibility.
`__COMPAT_LAYER=WIN7RTM` is not a valid substitute for target testing.

## How the Pi Windows 7 port works

Reference: [`misakano7545/pi-win7`](https://github.com/misakano7545/pi-win7),
especially its
[Windows 7 notes](https://github.com/misakano7545/pi-win7/blob/main/.pi/skills/win7.md).

The port uses:

- a pinned community Node.js runtime instead of the official Bun-based Windows
  executable;
- a portable JavaScript package rather than a Bun/SEA executable;
- PortableGit and mintty, with mintty providing the preferred real PTY;
- pinned compatible command-line tools such as ripgrep;
- explicit exclusion of incompatible native dependencies.

The builder pins Node `v22.24.0`, Git `v2.46.2.windows.1`, and ripgrep `14.1.0`.
The community Node runtime is not an official Node.js release. Keep runtime
versions, native dependencies, downloads, and provenance under review.

Runtime provenance reviewed on 2026-12-29:

- **Node.js v22.24.0:** the
  [official security release](https://nodejs.org/en/blog/release/v22.24.0/) and
  [December 2026 advisory](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases)
  identify it as a security release. The
  [community release](https://github.com/DeftKing/nodejs-win7/releases/tag/v22.24.0)
  asset `node-v22.24.0-win-x64.7z` (API asset `880996326`, 23,305,005 bytes)
  reports SHA-256
  `fa6cba917363d52eb8cab37ac779c0c232817cb014ecb683849a2e1eb93a1f4a`, matching
  `NODE_SHA256`. The GitHub release API reports that digest, and the
  repository's Git LFS pointer (`12d4614010139873043dc0d05960be6c9df87e49`)
  records the same OID and 23,305,005-byte size. The official Node.js release
  source's SHASUMS instead lists
  `07780d22875a0472c8be4bb26455ca4d8536d1375aa4936c3027d8626a625b0e` for its
  `node-v22.24.0-win-x64.7z`; that is a different artifact from the community
  Windows 7 archive. The community Windows 7 claim is not target validation, and
  neither archive was downloaded and independently re-hashed.
- **PortableGit v2.46.2.windows.1:** the
  [release notes](https://github.com/git-for-windows/git/releases/tag/v2.46.2.windows.1)
  list SHA-256
  `58ae5c1a27d3f9ce8518c1a187860973cfa4dd604f518350e84f7baf418fc9fa` for
  `PortableGit-2.46.2-64-bit.7z.exe` (API asset `194599372`, 61,723,136 bytes),
  matching `GIT_SHA256`. The API digest is null and the archive was not
  independently re-hashed.
- **ripgrep 14.1.0:** the
  [release](https://github.com/BurntSushi/ripgrep/releases/tag/14.1.0) and
  [Windows checksum asset](https://github.com/BurntSushi/ripgrep/releases/download/14.1.0/ripgrep-14.1.0-x86_64-pc-windows-msvc.zip.sha256)
  list SHA-256
  `fe4f75edfaa50f0d4fecbf47696b7629f3449c9c2c5a4da828753139e5a2e203` for
  `ripgrep-14.1.0-x86_64-pc-windows-msvc.zip` (API asset `144124466`, 2,020,417
  bytes), matching `RG_SHA256`. The checksum asset was retrieved directly as
  text on 2026-12-29; the archive was not independently re-hashed.
  [Issue #2690](https://github.com/BurntSushi/ripgrep/issues/2690) is closed and
  the release notes identify its memory-growth fix, so this is a fixed-bug
  disposition rather than an open CVE claim.
- **Tracked bundled ripgrep:** `packages/core/vendor/ripgrep/rg-win32-x64.exe`
  has SHA-256
  `5075519d24e22733aacdddd218c7023fc94c49150397e1eda5c4f6b866c3174e`, PE machine
  `0x8664`, and embedded version 13.0.0. `scripts/download-ripgrep-binaries.ts`
  identifies `microsoft/ripgrep-prebuilt` `v13.0.0-10`; byte-level comparison
  with that release archive remains pending under F5/A2.
- **License provenance:** `NODE-LICENSE.txt` matches the community release's
  SHA-256 `c738ae413cf561f174e34f6961f8ca458aae2369a73640dda6234c629b98bcc4`.
  `PI-WIN7-LICENSE.txt` has SHA-256
  `0567286d50b2c4b4afae9b98caa0824e38e68ea3bb9382782232e0af372cd1ef` and a
  trailing newline; the current upstream `main` license has SHA-256
  `4780a6e9d4b2213784027092b8f305d49059728495fab1ddb93f3c6fb8b283c7` and no
  trailing newline. The text is otherwise identical. Keep the exact source
  revision review under A2/F5; do not silently normalize the packaged file.

**F1 source/metadata review:** GitHub release APIs, the community Git LFS
pointer, official Node.js release/advisory source files, the ripgrep checksum
asset, and GitHub Advisory Database entry `GHSA-3479-wg9c-498m` were checked on
2026-12-29. Exact metadata hashes and advisory dispositions are recorded below;
no runtime pin was changed. F1 remains open because independent archive
acquisition/re-hashing is incomplete and the CVE-2026-143936 impact discrepancy
is unresolved. Windows 7 validation remains open under B3. These are metadata
checks, not independent archive hashes or proof of Windows 7 compatibility.

### December 2026 Node advisory disposition

The
[official December 2026 advisory](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases)
and
[official Node 22.24.0 release notes](https://nodejs.org/en/blog/release/v22.24.0/)
were checked on 2026-12-29. The release notes list these fixes:

- **High:** `CVE-2026-143941`, `CVE-2026-143942`, `CVE-2026-143943`, and
  `CVE-2026-143948`.
- **Medium:** `CVE-2026-143884`, `CVE-2026-143936`, `CVE-2026-143937`,
  `CVE-2026-143938`, `CVE-2026-143940`, `CVE-2026-143947`, `CVE-2026-144275`,
  `CVE-2026-144276`, `CVE-2026-144277`, and `CVE-2026-144283`.
- **Low:** `CVE-2026-123873`.

The advisory’s impact text for `CVE-2026-143936` names Node 26.x/24.x, and the
[GitHub Advisory Database entry `GHSA-3479-wg9c-498m`](https://github.com/github/advisory-database/blob/main/advisories/unreviewed/2026/12/GHSA-3479-wg9c-498m/GHSA-3479-wg9c-498m.json)
has the same impact statement, while the 22.24.0 release notes list that fix.
The advisory also lists `CVE-2026-143946` as Node 26.x only and
`CVE-2026-143949` as Node 26.x/24.x only; neither appears in the 22.24.0
notable-fix list. This source discrepancy is recorded rather than resolved by
assumption. The official and community Windows x64 archive hashes also differ,
so these statements do not prove that the community archive contains the fixes;
independent archive verification remains A3/F5.

### Host verification recorded on 2026-12-29

- Earlier focused core tests: **7 files, 530 passed, 2 skipped**. They cover
  bundled native `rg.exe` selection, trusted system paths with spaces/non-ASCII
  characters, direct argument spawning, and `GrepTool` fallback registration
  when ripgrep is unavailable or rejected.
- F2 host review added a real-filesystem development-layout resolver test. The
  focused ripgrep/path/executable suites passed **3 files, 369 tests, 39
  skipped**; core TypeScript and targeted ESLint checks also passed. The tracked
  Linux x64 binary reports ripgrep **13.0.0 (rev `af6b6c543b`)** and has SHA-256
  `7cdd80707c2841da469a64be650fcdbaa76c6c80aa9e8bd823eb96cafc39f827`. The
  tracked Windows executable has SHA-256
  `5075519d24e22733aacdddd218c7023fc94c49150397e1eda5c4f6b866c3174e`. These are
  host/static results, not staged-package or Windows 7 execution.
- Earlier focused CLI restart/update tests: **5 files, 97 passed**. The standard
  Windows-mode case preserves `process.execArgv`, existing `NODE_OPTIONS`, and
  script arguments; the existing child guard prevents recursive relaunch.
  `gemini.test.tsx` also passed **49 tests with 1 skipped** when run with
  `GEMINI_CLI_TRUST_WORKSPACE=true`.
- A1 host review on 2026-12-29 passed **3 files, 88 tests, 1 skipped** for
  process/relaunch/memory tests with `GEMINI_CLI_TRUST_WORKSPACE=true`; the full
  script suite passed **20 files, 245 tests**. `scripts/start.js` now invokes
  helper and child processes with `process.execPath` and direct argument arrays,
  and `node scripts/start.js --version` returned the expected version. These
  checks do not cover a real Windows restart or normal-Windows regression.
- F3/F4 host review: package shim/launcher tests passed **2 files, 18 tests**;
  CLI terminal capability, mouse, and theme tests passed **4 files, 81 tests**.
  The verifier and documentation still explicitly mark PowerShell 2.0 support as
  unverified. No Windows 7 console/mintty target, PowerShell runtime, or target
  TLS diagnostics were available.
- Earlier Windows 7 package tests: **10 passed**, including network-free
  missing-download, hash-mismatch, and valid-cache checks of the builder's hash
  function. The current package suite passes **15 tests**. A raw ripgrep asset
  download attempt on 2026-12-29 failed after redirect to a release-assets host
  outside the sandbox's allowed egress; the partial file was removed. This is
  not independent archive-byte verification.
- A2 host audit: focused PTY, keychain, and compatibility tests passed **4
  files, 68 tests**. The current host bundle has **424 files**, zero symlinks,
  and no standalone `.exe`, `.dll`, `.node`, `.wasm`, `.so`, or `.dylib` files.
  Dynamic native loaders, embedded assets, and third-party clipboard/PowerShell
  paths still require staged-package review.
- Earlier broader config suites: core **14 files, 511 passed**; CLI **40 files,
  1217 passed, 1 skipped** with `GEMINI_CLI_TRUST_WORKSPACE=true`.
- Earlier host bundle inventory: **424 files, 52,001,723 bytes**, with no
  standalone `.node`, `.exe`, `.dll`, `.wasm`, `.so`, or `.dylib` files. The
  tree-sitter WASM payloads are embedded in JavaScript chunks. Static PE
  inspection covered the tracked ripgrep executable and the two clipboardy
  fallback executables; hashes and imports are recorded in the ignored local
  report `.artifacts/reference/pe-audit.json`. An independent `objdump`/SHA-256
  cross-check on 2026-12-29 verified all three entries (130, 128, and 105
  imports). The clipboardy files are dependency fallbacks, not files in the
  current host bundle. Their imports and the ripgrep imports still require
  target review; no API compatibility or provenance conclusion is inferred from
  the report. The bundle also contains third-party PowerShell code, including
  `systeminformation`’s `Unrestricted` path; that path remains an F4/A2 review
  item rather than an approved compatibility or security disposition.

### Additional source hardening on 2026-12-29

- Guarded Windows platform/release lookups and added regression coverage for
  unavailable OS APIs and the explicit compatibility override.
- Applied the compatibility environment in both the CLI entry point and the
  development launcher before either path loads core-dependent subprocesses.
- Isolated the mintty startup probe in a private temporary directory and added a
  host handshake test with spaces and non-ASCII characters in package paths.
- Expanded the staged-package checksum manifest, added checksum/path/native-file
  and symlink checks, and made bundle asset copying materialize symlinks instead
  of retaining build-host links. The builder now refuses bundle symlinks.
- Latest focused host run after the launcher fix: core **6 files, 236 passed**;
  CLI **3 files, 41 passed** with `GEMINI_CLI_TRUST_WORKSPACE=true`; script and
  package tests **3 files, 19 passed**. Targeted ESLint and syntax checks passed
  for the launcher and package checker.
- Full workspace build and production bundle passed. Normal and explicit Windows
  7 compatibility-environment `bundle/gemini.js --version` smoke tests both
  returned `0.76.0-nightly.20261215.ga637190d5`.
- Current host bundle inventory: **424 files, 52,002,113 bytes**, with **zero
  symlinks** and no standalone `.node`, `.exe`, `.dll`, `.wasm`, `.so`, or
  `.dylib` files. This is a host inventory, not a staged-package or target
  compatibility result.

These are host tests and static inspections only. F2, F3, F4, and A1 remain open
because staged-package execution, target console/PowerShell/TLS validation, and
normal-Windows regression checks are not complete. No portable package was built
or staged in this pass, and no Windows 7 binary or target behavior was executed
or validated. The bundle still contains third-party clipboard/PowerShell code,
including an existing `-ExecutionPolicy Bypass` argument and references to
clipboard fallback executables that are not present in the bundle. That path was
not introduced or changed here and remains an A2/F5 review item; dynamic native
module loaders and embedded assets also require staged-package review.

## Windows 7 implementation plan

### 1. Freeze the target

Support only Windows 7 SP1 x64 (NT 6.1.7601) as the experimental target. Pin the
Node.js runtime and external tools. Use mintty for interactive sessions and
treat the old console as a limited fallback. Disable automatic self-updates.

### 2. Audit the runtime and dependencies

Inspect the production bundle and dynamic imports for native `.node` modules,
SEA/Bun assumptions, missing Node APIs, and external executables. Check ripgrep
and other PE binaries for required Windows APIs. Do not add native dependencies
without a Windows 7 compatibility review.

### 3. Finish source compatibility guards

Keep detection behind the existing compatibility helpers and explicit test
override. Apply fallbacks before native modules load. Preserve these behaviors:

- `child_process` instead of ConPTY;
- encrypted file credentials instead of native keytar;
- automatic updates disabled;
- safe local restart with recursion prevention only in the supervisor child.

Add tests for automatic detection, the override, unavailable OS APIs, and normal
Windows versions.

### 4. Build the frozen portable package

The builder must:

1. Build the normal CLI JavaScript bundle.
2. Download pinned components and verify SHA-256 hashes.
3. Exclude unused native modules from the bundle.
4. Stage PortableGit/mintty, ripgrep, launchers, settings, checksums,
   provenance, and third-party licenses.
5. Place generated files in ignored `.artifacts/`, not in Git.

### 5. Handle terminal limitations explicitly

Verify that mintty actually started its child instead of trusting mintty's
immediate exit status. Console shims may address dimensions, resize, raw/TTY
behavior, and ANSI rendering, but they cannot recreate all mouse, modified-key,
or console behavior. Document those limits rather than claiming console
equivalence.

### 6. Verify in layers

- Static: package contents, syntax, imports, and hashes.
- Host: unit tests, bundle startup, `--version`, and headless startup.
- Target commands: Node, Git, ripgrep, CLI startup, authentication failures, and
  a non-interactive model request.
- Real interactive target: multiline input, modified keys, mouse scrolling,
  resize, colours, restart, and clean exit.
- Provider: a real unary and streaming request through the selected
  authentication path.

A modern Windows CI runner cannot prove Windows 7 compatibility. Real hardware
or an equivalent legacy environment remains a release gate.

### 7. Control updates and security

#### Automatic updates and reviewed rebuilds

Keep automatic updates disabled in compatibility mode. `checkForUpdates()`
returns before package/version lookup, `handleAutoUpdate()` returns before
emitting update events or spawning an update process, and `setUpdateHandler()`
also ignores update events and delayed messages while compatibility mode is
active. The `enableAutoUpdateNotification` setting is checked before sandbox
update notices.

For an update, review source and dependency changes, rebuild the complete
JavaScript bundle and portable package, verify pinned component hashes and
provenance, and rerun host and real Windows 7 validation. Do not use
`npm update`, a self-update command, or a newly downloaded runtime as an
unreviewed security fix. A reviewed rebuild is required for changes; it does not
itself supply security fixes or prove compatibility.

#### Encrypted-file credentials are not DPAPI

`KeychainService` skips native keytar when compatibility mode or
`GEMINI_FORCE_FILE_STORAGE=true` is active and uses the existing `FileKeychain`
at `.gemini/gemini-credentials.json` in the Gemini home directory. It encrypts
the credential JSON with AES-256-GCM, a random 12-byte IV, and a 16-byte
authentication tag.

This is **not an OS keychain/DPAPI guarantee**. The AES key is derived with
`scryptSync` from the hardcoded application value `gemini-cli-oauth` and a salt
containing the hostname and username. Those public/predictable values and the
hardcoded application value do not provide a secret-key boundary against an
attacker who can read the profile and obtain the host/user values. The fallback
does not itself apply DPAPI or OS-keychain ACL/prompt protections; inherited
profile ACLs still matter. Requested directory mode `0700` and file mode `0600`
are POSIX requests and do not create Windows ACL isolation. Protect the profile
and credential file, and rotate credentials if exposure is suspected.

The host fallback test covers selection, encrypted round-trip storage, listing,
and deletion with non-ASCII service/account strings in a temporary directory.
Restricted and non-ASCII Windows account behavior, profile ACLs, and real
credential use remain **B3** target tests; they are not passed by that host
test.

## Node, sandbox, and security controls

Gemini CLI itself is a TypeScript/Node application. Disabling sandboxing does
**not** remove Node from startup: `scripts/win7/package/gemini.bat` still
invokes `node.exe`. A Node-free CLI would require a separate native PowerShell
or Go port, not a configuration change. The unfinished third-party agents are
not a drop-in replacement.

There are two independent sandbox controls:

- **Full-process sandbox:** `tools.sandbox` in `settings.json`.
- **Per-tool sandbox:** `security.toolSandboxing` in `settings.json`.

Both default to `false`. The portable Windows 7 package now writes both as
`false`; normal Windows behavior is unchanged. Disabling sandboxing does not
disable the separate confirmation and policy systems. It also does not remove
the Node-based CLI orchestration.

For a beginner, the portable settings equivalent is:

```json
{
  "tools": {
    "sandbox": false
  },
  "security": {
    "toolSandboxing": false
  }
}
```

`GEMINI_SANDBOX=false` is the environment-level disable override and takes
precedence over the sandbox setting. To enable a mode deliberately, use
`tools.sandbox: "windows-native"` for full-process Windows sandboxing or
`security.toolSandboxing: true` for per-tool sandboxing. Do not treat bare
`--sandbox` as a Windows-native enable switch: the existing loader auto-detects
Docker/Podman for that form and can fail when neither is installed.

The Windows sandbox manager is orchestrated by Node, but its isolation helper is
a separate C# executable. The helper still needs compilation or a shipped binary
and real Windows 7 validation. Keeping both modes off avoids that native helper
dependency; it does not make the main CLI Node-free. The current Node reduction
strategy remains a compatible pinned runtime plus exclusion of unused native
modules. A native rewrite is a separate, explicitly approved project.

## Google Search grounding and toggle

The current code has a `google_web_search` utility. Its `web-search` model
configuration sends a separate `googleSearch` request through the existing
content generator and extracts grounding sources and citations. The main chat
currently exposes function declarations; it does **not** automatically enable
chat-level native grounding for every model.

The new `tools.googleSearch` boolean setting defaults to `true` to preserve
existing behavior. Setting it to `false` adds `google_web_search` to the core
excluded-tool set, hides the tool, and removes `googleSearch` and
`googleSearchRetrieval` declarations from resolved model configurations while
preserving unrelated tools. The separate `web_fetch`/`urlContext` path is not
disabled. Filtering applies to resolved default and custom model configuration;
it is not a native-provider capability gate. A direct invocation of a stale
search tool also returns without making a model request. Setting it back to
`true` restores the tool and model declarations unless another exclusion still
applies. This setting does not implement an Antigravity provider or automatic
chat-level grounding.

The reference agents show why provider behavior must be explicit:

- Gemma uses a model-driven search tool and a separate Antigravity `web_search`
  request type. Its non-native fallback is not a reason to silently claim Google
  grounding.
- Agy-open-astra has a search-only preflight because its private endpoint can
  reject built-in Google Search mixed with local function declarations.
- Both read account-advertised `webSearchModelIds`; a hard-coded model list is
  not proof of account support.

The native provider now detects the separate `googleSearch` utility request,
uses the account's first advertised `webSearchModelIds` entry, and sends
`requestType: "web_search"`. It fails explicitly when the account advertises no
search model rather than returning an empty-looking success. The existing
`tools.googleSearch` setting gates the tool and declaration. Host contract tests
cover the request type/model and the missing-capability case; preserve grounding
metadata/source URLs and treat retrieved pages as untrusted evidence.

On 2026-12-30, the user reported on Pi-win7 that authentication and ordinary
chat worked, but GoogleSearch returned “No information found.” Source tracing
found that the provider was sending every generation request as
`requestType: "agent"` and not using `webSearchModelIds`. The host-side fix is
implemented in the current working tree: search requests use
`requestType: "web_search"` and enable server-side invocation reporting; the
provider tries advertised search models until grounding metadata is returned,
and fails explicitly if none is usable. The search utility also retains source
URLs and query metadata when the provider supplies no summary text. Focused
mocked provider/tool tests pass, but Windows 7 retest remains pending. No live
request was made from this development environment.

Relevant current files: `packages/core/src/tools/web-search.ts`,
`packages/core/src/config/defaultModelConfigs.ts`, and
`packages/core/src/core/client.ts`. Additional provider contract coverage
remains required before any authorized live request.

## Windows 7 shell routing: optional separate track

Shell routing is a separate, user-requested track. A single user-controlled
setting selects auto, PowerShell, cmd, or Git Bash; model-directed shell
selection is not implemented. The default remains `auto`, so the existing
PowerShell/pwsh behavior is unchanged unless the user opts in.

### Current code facts

- `getShellConfiguration()` supports the configured shell. `auto` still prefers
  `pwsh.exe` and falls back to `powershell.exe` on Windows.
- Git Bash checks `tools.shell.gitInstallRoot` (`usr/bin/bash.exe`, then
  `bin/bash.exe`) and then searches PATH. Bash runs as a login shell.
- Windows 7 compatibility still disables PTY and uses `child_process`; the
  selected shell has not been exercised on Windows 7.
- `run_shell_command` already has command parsing, sandbox, confirmation,
  background, and process-lifecycle logic. The selector uses that existing
  execution path; it does not add a separate dispatcher.
- Prompt composition is primarily in `packages/core/src/prompts/snippets*.ts`
  and `promptProvider.ts`, not only in `packages/core/src/core/prompts.ts`.

### Recommended design

1. Keep the existing tool and automatic default. Shell selection is now
   settings-controlled and not LLM-selectable.
2. Prefer direct executable-plus-argument-array spawning for simple commands and
   application launches. This avoids shell quoting and can be faster than adding
   a shell.
3. If model selection is required, make it confirmation-gated and evaluate the
   effective command and shell in the policy engine. Never use shell selection
   to bypass permissions.
4. Prefer a structured Windows application-launch path for GUI programs. A
   generic `run_cmd_command` is not a safe shortcut unless it uses the same
   sandbox, confirmation, and command-policy checks as the existing shell tool.

### Draft corrections

- Do not use `-ExecutionPolicy Bypass`.
- Do not globally inject `chcp 65001` or set `windowsVerbatimArguments: true`.
  Test encoding and argument handling per child process instead.
- Do not replace `close` with `exit` plus a global 250 ms timer. Keep `close`
  for normal commands; use a dedicated detached launch path with ignored or
  redirected stdio, and make finalization idempotent.
- Use UTF-16LE `-EncodedCommand` only for complex PowerShell scripts when
  needed; test native executable argument passing separately.
- Probe pwsh availability and Windows 7 compatibility explicitly, with a tested
  `powershell.exe` fallback.
- Gate prompt guidance on `isWindows7CompatibilityEnabled()`. State preferences,
  not rules that force the model to use every shell.

### Shell implementation acceptance criteria

Host validation currently covers the shell resolver, configured Git Bash root
and PATH fallback, settings dialog, and typechecks. Still required: explicit
resolver/quoting coverage for each profile, missing-binary behavior,
Unicode/nested-quote and exit/abort coverage, and real Windows 7 tests for each
shell selected for use. Benchmark startup latency on the target before changing
the automatic default.

## Antigravity endpoint: current architecture

Do not confuse three different paths:

1. **Antigravity CLI (`agy`):** existing help, banner, IDE-installation, and
   migration code. This is integration with a separate CLI, not a Gemini CLI
   model provider.
2. **Gemini-compatible gateway:** `packages/core/src/core/contentGenerator.ts`
   already supports `AuthType.GATEWAY`. `GOOGLE_GEMINI_BASE_URL` selects a
   custom `baseUrl` for the existing `GoogleGenAI` client.
3. **Code Assist:** `packages/core/src/code_assist/server.ts` implements a
   distinct authenticated protocol using `CODE_ASSIST_ENDPOINT`,
   `CODE_ASSIST_API_VERSION`, method URLs, and SSE. Do not reuse it without
   proof of protocol compatibility.

Official Antigravity documentation describes `agy` settings such as
`"modelProvider": "gemini"`, `GEMINI_API_KEY`, and optional
`GOOGLE_GEMINI_BASE_URL`. That does not establish a native Antigravity provider
contract for Gemini CLI. See:

- [Antigravity Gemini API setup](https://antigravity.google/docs/gemini-api/)
- [Antigravity authentication](https://antigravity.google/docs/install/)

## Antigravity implementation decision

The working tree already contains a native-provider draft based on the
commit-pinned Gemma and agy-open-astra source review below. That source review
is evidence for the draft, not an authoritative Google contract or proof of
account access. Before treating the provider as production-ready, verify:

- base endpoint and API path/version;
- authentication method and required scopes;
- request and response schemas;
- streaming format;
- model identifiers and relevant generation parameters;
- supported operations such as model listing and token counting.

Never put API keys, OAuth tokens, or other credentials in chat, documentation,
URLs, logs, or tests.

A separate loopback adapter is another option to evaluate if isolation is more
important than a core provider change. It is **not an approved decision or an
implementation**. Any adapter must preserve endpoint validation, authentication,
streaming, search-only behavior, and credential redaction, and must be reviewed
separately from the Windows 7 MVP.

### If the endpoint speaks the Gemini API

Reuse the existing `GATEWAY` and `GoogleGenAI` path. Do not add another
`AuthType` or a parallel Gemini client.

1. Confirm the exact base URL, API version, authentication header, and model
   IDs.
2. Add focused tests for URL selection, API keys, unary/streaming responses,
   model aliases, errors, and credential redaction.
3. Document endpoint configuration and any Antigravity-specific model mapping.
4. Run the request through both host tests and the Windows 7 portable package.

### Native-provider draft status

The draft has an `AuthType.ANTIGRAVITY` provider, local token-file discovery
(without login or automatic refresh), project/model discovery, unary and
streaming request handling, cancellation, and response/error conversion. The
model catalog is now connected to the CLI picker and `/model set`. Mocked
contract tests cover the provider and model selection; no real service request
has been made from this development environment. The user has reported
successful local-token authentication and ordinary chat on Pi-win7. The initial
search failure was traced to an agent request type; the working tree now uses
`web_search` and an advertised search model, but that fix has not been retested
on Windows 7. Remaining gates are authoritative contract review, search retest,
and broader Windows 7 validation. These results do not establish a production
contract.

### 2026-12-30 account-restriction handoff

The Pi-win7 report showed two distinct outbound services. Requests to
`daily-cloudcode-pa.googleapis.com/v1internal` are the experimental Antigravity
provider's model traffic; the inspected request headers include a bearer token
(redacted in the report), `Client-Metadata` identifying `ANTIGRAVITY`,
`User-Agent: antigravity`, and
`X-Goog-Api-Client: google-cloud-sdk vscode_cloudshelleditor/0.1`. Its JSON
envelope contains the model, project, request ID, and converted prompt,
system-instruction, and tool fields. The CLI's `countTokens` call is also on
this provider path.

The separate `play.googleapis.com/log` request shown in DevTools is Gemini CLI's
Clearcut usage-statistics logger, not an Antigravity model request. The setting
`privacy.usageStatisticsEnabled` defaults to true; its prompt event records
prompt length, not prompt text. OpenTelemetry telemetry is a separate feature
and defaults to disabled. The usage-statistics setting can be turned off and
takes effect after restarting the CLI.

Observed sequence: a 401 `UNAUTHENTICATED` on Antigravity `countTokens` and
streaming was followed by successful ordinary chat after restarting the CLI.
Later, a 403 with `PERMISSION_DENIED` / `TOS_VIOLATION` stated that the service
was disabled for the account. The same token reportedly worked in Gemma for
months. These facts do not establish why Google restricted the account, whether
the API-key experiment contributed, or whether request payload or telemetry
caused it. Do not claim causation, tracking-based enforcement, or a protocol
violation without evidence from Google. Any issue report should describe the
observed request headers/payload shape and error sequence as observations,
redact credentials and prompt contents, and distinguish the two outbound
services. Do not retry with alternate credentials to bypass the restriction.

## Immediate next actions

1. Verify the review’s external claims against primary sources before changing
   runtime pins or security behavior.
2. Finish the Windows 7 MVP verification track: ripgrep discovery/trust, console
   and PowerShell behavior, PE imports/hashes, package contents, and real
   Windows 7 validation. There is no generated bundle/package in this checkout;
   the existing package builder still downloads pinned Node, Git, and ripgrep.
3. On the target, smoke-test the configured shell and installed Git/ripgrep.
   Shell routing is implemented in the working tree; Windows 7 compatibility is
   not yet proven.
4. Antigravity account model discovery and selection are wired in the working
   tree. The user has tested login and ordinary chat on Pi-win7; retest the
   corrected `web_search` request there. Keep provider-contract review and live
   endpoint conclusions separate; this development environment made no live
   request.
5. Regenerate the review ZIP after the papers are updated and keep later branch
   commits distinct from the already-merged PR #1.

## Appended source review: gemma and agy-open-astra (2026-12-29)

### Sources inspected

The following third-party source snapshots were inspected directly; they are not
Google documentation and do not prove account access or Windows 7 support:

- [`gemma` at `45cc617`](https://github.com/E-ui-cell/gemma/tree/45cc617325a141a14bf9bca6979838db6b4f560d),
  a PowerShell coding agent with a dedicated Antigravity provider.
- [`agy-open-astra` at `f6e08df`](https://github.com/E-ui-cell/agy-open-astra/tree/f6e08df1317be7979fc13fbab57f546d008a5b69),
  an independent Go implementation of an Antigravity-compatible workflow.

No live Antigravity requests were made during this review. The findings below
are source-level implementation evidence, not a verified production contract.

### Shared Antigravity protocol

Both implementations use the **Code Assist-style internal RPC protocol**, rather
than the public Gemini Developer API gateway:

- Default Antigravity endpoint: `https://daily-cloudcode-pa.googleapis.com`.
- RPC URLs have the form `/v1internal:<method>`. Streaming uses
  `/v1internal:streamGenerateContent?alt=sse`.
- `loadCodeAssist` supplies Antigravity metadata and returns
  `cloudaicompanionProject`, which is required as the request `project`.
- `fetchAvailableModels` retrieves the account's model catalog.
- `generateContent` handles unary requests; `streamGenerateContent` handles SSE.
- Requests use `Authorization: Bearer <access-token>` plus Antigravity identity
  headers. The reviewed code uses `ideType=ANTIGRAVITY`,
  `platform=PLATFORM_UNSPECIFIED`, and `pluginType=GEMINI` in metadata.

Agy-open-astra allows the endpoint to be overridden through `CLOUD_CODE_URL`,
`AGY_CLOUD_CODE_URL`, or `CODE_ASSIST_ENDPOINT`, in that order. Gemma's reviewed
request paths hard-code the daily endpoint.

The generation envelope used by both references is:

```json
{
  "project": "<cloudaicompanionProject>",
  "requestId": "agent-<random-id>",
  "request": { "contents": [], "systemInstruction": {} },
  "model": "<provider-model-id>",
  "userAgent": "antigravity",
  "requestType": "agent"
}
```

Google Search uses a separate `requestType` of `web_search`; both references
also read `webSearchModelIds` from the model catalog when selecting a search
model.

### OAuth and credential handling

The reviewed implementations share this authentication shape:

- Authorization endpoint: `https://accounts.google.com/o/oauth2/v2/auth`.
- Token endpoint: `https://oauth2.googleapis.com/token`.
- Callback: `https://antigravity.google/oauth-callback`.
- OAuth uses PKCE with `S256`, a random `state`, `access_type=offline`, and
  `prompt=consent`; the user pastes the authorization code or callback URL.
- Requested scopes are `aicode`, `cloud-platform`, `userinfo.email`,
  `userinfo.profile`, `cclog`, `experimentsandconfigs`, and `openid` under the
  Google OAuth scope URLs used by the source.
- The default token path is `~/.gemini/antigravity-cli/antigravity-oauth-token`.
- The token JSON contains `auth_method`, access/refresh tokens, token type, and
  expiry. Expired access tokens are refreshed with the refresh-token grant.
- Agy-open-astra also supports `AGY_OAUTH_REFRESH_TOKEN` for unattended use and
  caches the refreshed access token in memory without writing that environment
  refresh token back to disk. Gemma can discover and rotate multiple token
  files.

Both sources contain an installed-app OAuth client ID/secret, obfuscated in the
reviewed code, with `AGY_GOOGLE_CLIENT_ID` and `AGY_GOOGLE_CLIENT_SECRET`
overrides. Those values are intentionally not reproduced here. They are a
different authentication identity from this repository's existing Code Assist
OAuth setup; a shared token path alone does not prove cross-client
compatibility.

**Do not copy the embedded client values or the plain JSON token-storage
behavior into Gemini CLI.** Use an authorized Antigravity OAuth flow and retain
this repository's encrypted credential-storage fallback. Avoid Gemma's broad
discovery and rotation across arbitrary token files as a default security
boundary.

### Request, response, and streaming details

- Both implementations force `systemInstruction.role` to `user` for Antigravity.
- Gemma removes `safetySettings` from Antigravity requests. Agy-open-astra
  retains them; its tests explicitly assert that behavior. Do not assume the two
  implementations have identical payload sanitization.
- Unary responses are wrapped as `{ "response": { "candidates": [...] } }`, with
  optional provider error, trace, metadata, and usage fields.
- SSE events can contain the same `response` wrapper or top-level `candidates`.
  The parsers handle `[DONE]`, multi-line `data:` fields, final events at EOF,
  usage metadata, finish reasons, thoughts, grounding, and fragmented tool
  calls.
- Agy-open-astra merges function-call fragments by provider call ID or part
  index while preserving distinct calls. Its stream retry logic uses one request
  ID per logical turn, up to four attempts, fresh connections, replay-text
  suppression, and context cancellation. It deliberately does not apply a total
  HTTP timeout to an active SSE response.
- Gemma supports line, delta, and disabled streaming modes and rotates
  credentials on selected authentication, quota, and capacity failures.

### Model catalog and identifiers

Both references treat the Antigravity catalog as dynamic rather than relying
only on a fixed public model list:

- Catalog collections may be named `models`, `modelInfos`, `availableModels`, or
  `availableModelInfos`, and may be arrays or objects.
- IDs are read from fields including `catalogId`, `modelId`, `id`, `slug`,
  `model`, and `name`; a leading `models/` prefix is removed for requests.
- Agy-open-astra preserves explicit model IDs at request construction, filters
  obvious helper/internal entries, and canonicalizes selected known catalog
  aliases. Its tests cover custom IDs, duplicate display names, and legacy-model
  filtering.
- Gemma's source default is `gemini-3.1-flash-lite`; Agy-open-astra's
  Antigravity default is `gemini-3.8-flash-medium` (its separate Developer API
  default is `gemini-3.8-flash`). These are hard-coded source defaults, **not
  verified account availability**.
- Gemma maps effort settings into `generationConfig.thinkingConfig`, using
  `thinkingLevel` for Gemini 3 and `thinkingBudget` for Gemini 2.5.
  Agy-open-astra reads provider-advertised reasoning effort metadata where
  available.

### What this means for Gemini CLI

The existing Code Assist code is a useful transport reference, but it is not a
drop-in Antigravity implementation:

- This repository defaults to `https://cloudcode-pa.googleapis.com`, while both
  third-party references use `daily-cloudcode-pa.googleapis.com`.
- This repository's converter builds a Code Assist request with `user_prompt_id`
  and optional credit fields. The Antigravity references instead use
  `requestId`, `userAgent`, and `requestType` in the envelope.
- The current Code Assist OAuth client, scopes, setup/onboarding flow, and
  storage are different from the Antigravity flow above. The current server also
  does not implement the third-party `fetchAvailableModels` catalog flow.
- The existing `GATEWAY` path calls public Gemini API endpoints such as
  `/v1beta/models/<model>:generateContent`; it does not call
  `/v1internal:<method>`.

Therefore, do **not** try to solve Antigravity support only by changing
`CODE_ASSIST_ENDPOINT` or `GOOGLE_GEMINI_BASE_URL`. If the goal is Antigravity
account models, use a separate native provider/authentication adapter with its
own request envelope and model catalog. Reuse the existing HTTP, conversion, and
SSE patterns where they match, but verify the wire contract with mocked tests
before any authorized live request.

Agy-open-astra has focused contract tests for the daily endpoint, consumer
project loading, request envelopes, custom model IDs, SSE parsing, retries,
grounding, and quota errors. The reviewed Gemma snapshot contains only a Windows
agent evaluation document under `tests/`, not equivalent automated Antigravity
provider tests. Treat Agy-open-astra's tests as implementation guidance, not as
proof of current Google behavior.

Neither reference establishes Windows 7 support. Gemma is aimed at Windows
PowerShell 5.1, and Agy-open-astra has a Go 1.20 Windows module file but its own
README says classic-console behavior has not been manually verified. Keep the
real Windows 7 hardware gate in this document.

### Reference papers

See [`PAPERS.md`](PAPERS.md) for the commit-pinned source files and official
documentation links.
