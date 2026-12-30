# Porting TODO — prioritized jobs

**Reference papers:** [`PAPERS.md`](PAPERS.md) contains the curated source and
documentation links. Read [`porting.md`](porting.md) for the high-level scope
and technical handoff, and [`README.md`](README.md) for the document map.

**Purpose:** detailed checklist for the experimental Windows 7 port and the
Antigravity endpoint work on this branch.

**Priority key:**

- **P0 — gate:** required before external handoff or any support/merge claim for
  the track that owns the item.
- **P1 — next:** implementation and validation work.
- **P2 — follow-up:** documentation and polish after behavior is stable.

Start with the P0 items that unblock the next agent. P1 jobs can proceed in
parallel; P2 jobs should not delay a necessary safety or validation fix. Track
separation below prevents a P0 item in one track from silently gating another.

**Status:** GitHub reports PR #1 as **merged** in merge commit `fe10d3b`
(`ceccb8a` is the PR head), and follow-up PR #2 as **merged** in merge commit
`80939c648ff32b230d8cb7ca719ec9714efad52b` (merged at `2026-12-30T00:21:10Z`).
The Helium review is triage input, not verified ground truth. External CVE,
upstream-issue, OS/KB, and platform claims require primary-source or target
environment verification before implementation.

**Account-restriction handoff (2026-12-30):** The user observed an Antigravity
`countTokens`/streaming 401, then ordinary chat worked after a CLI restart,
followed later by an account-level 403 `TOS_VIOLATION`. Source review found that
Antigravity RPC traffic and Clearcut usage statistics are separate outbound
paths; neither source evidence nor the observed sequence proves what caused
Google's restriction. Do not infer causation or suggest alternate credentials to
bypass it. Full evidence and safe-reporting notes are in
[`porting.md`](porting.md#2026-12-30-account-restriction-handoff).

The 2026-12-29 review completed F6, F7, D1, D2, and D3. The Antigravity mocked
contract-test item C4 is also complete. On 2026-12-30, the shell decision and
resolver items E1/E2 were completed in the working tree; Antigravity model-list
selection and configurable shell settings were also added. **Remaining jobs**
contains 25 open items. Real Windows 7 validation, package/PowerShell/provenance
gates, remaining shell-profile work, and the separate Antigravity track remain
open.

## Completed / verified

These items are complete for the current host-side scope. They do not establish
Windows 7 compatibility or complete the separate track gates.

### F. Helium review triage — completed items

- [x] **P1 · F6. Review settings, environment, credentials, and shell defaults**

  - Check settings robustness and environment precedence, the encrypted-file
    credential threat model, and existing shell routing. Preserve confirmation,
    policy, sandbox, and safe defaults; do not add LLM-selected shells or unsafe
    execution-policy/encoding bypasses.
  - Acceptance: focused tests and documentation record the results; optional
    shell routing remains a separate track.

- [x] **P2 · F7. Apply documentation corrections and refresh the archive**

  - Correct status and unsupported compatibility claims, keep external review
    claims labeled pending, and regenerate the documentation-only ZIP after the
    papers change.
  - Acceptance: `README.md`, `porting.md`, `TODO.md`, `PAPERS.md`, and included
    documentation agree; local-link and diff checks pass.

### C. Antigravity — completed draft item

- [x] **P1 · C4. Add contract tests before live testing**

  - Mocked HTTP/SSE tests cover URLs, headers, envelopes, wrapped and top-level
    responses, fragmented tool calls, retries, malformed data, cancellation, and
    model aliases.
  - Acceptance met: all tests use fake credentials and intercepted loopback
    fetches; no real service is contacted. The retry test also verifies POST
    retry behavior, and the alias test verifies `models/` normalization.

### D. Handoff and release gates — completed items

- [x] **P1 · D1. Run final host checks**

  - Focused toggle/model/search tests, CLI config tests, package tests, ESLint,
    core/CLI type checks, schema/docs checks, bundle/version smoke, package
    source checks, and `git diff --check` pass.
  - The full core config suite was rerun after the remaining edits: 14 files and
    511 tests passed. The CLI config suite also passed: 40 files and 1217 tests,
    with 1 skipped.

- [x] **P2 · D2. Update the documentation status**

  - Keep `README.md`, `porting.md`, `PAPERS.md`, and this checklist accurate
    about what is implemented and what remains unverified.

- [x] **P0 · D3. Publish the follow-up branch and review handoff**

  - Commit all intended files on `arena/2a4dc640-gemini-cli` and push that
    branch.
  - PR #1 is already merged; open a new draft PR to `main` only for a new
    follow-up review, with the test results and remaining validation gates.
  - Give another agent the branch/PR URL and exact commit SHA; instruct it to
    work from that branch rather than restarting from `main`.
  - Handoff: PR #2 (https://github.com/E-ui-cell/gemini-cli/pull/2) was opened
    as a draft and is now merged in merge commit
    `80939c648ff32b230d8cb7ca719ec9714efad52b`. Another agent should use the
    current branch and preserve its change set rather than restarting from
    `main`; the remaining validation gates below are still open.

## Present in the working tree — not a validation claim

- Windows NT 6.1 detection, compatibility overrides, and guarded OS release
  lookups.
- `child_process` shell fallback, encrypted file credential fallback, and
  disabled automatic updates in compatibility mode.
- Portable-package scaffolding, launchers, terminal shims, provenance, and
  licenses under `scripts/win7/`.
- Guarded Windows OS lookups, a private mintty startup probe, self-contained
  bundle asset copying, staged checksum/native-file/symlink checks, and
  compatibility initialization in both CLI and development launchers.
- Initial Windows 7 documentation and the agent handoff in `porting.md`.
- Source-level review of third-party Antigravity implementations in `gemma` and
  `agy-open-astra`.
- 2026-12-30 working-tree changes (uncommitted): the Antigravity model catalog
  now reaches the CLI model picker and `/model set`; local Gemma token-file
  support is tested, with no login, refresh, or live request added. The shell
  setting now offers `auto`, PowerShell, cmd, and Git Bash; Git Bash can resolve
  from a configured Git for Windows root and then PATH. `auto` remains the
  default. Host validation passed: 141 core shell tests, 65 CLI settings tests,
  31 CLI model tests, 23 Antigravity core tests, both package typechecks, and
  Prettier. These checks do not prove Windows 7 or live endpoint behavior.
- Portable Windows 7 settings disable full-process and per-tool sandboxing by
  default; normal Windows settings are unchanged.
- `tools.googleSearch` toggles the existing `google_web_search` tool and removes
  built-in Google Search declarations from resolved model configurations when
  disabled. Native Antigravity chat grounding is not implemented.

### Antigravity draft progress — not a contract approval

- A separate native provider draft now covers project discovery, model catalogs,
  unary/SSE generation, token counting, cancellation, response conversion,
  errors, retries, and credential redaction.
- `AuthType.ANTIGRAVITY` and the CLI/ACP authentication path are present.
- C1/C2 still require an authoritative contract and integration-path decision;
  C3 remains subject to final review, C5 requires explicit live-test
  authorization, and C6/C7 native grounding and its tests remain open.

These items do **not** establish Windows 7 compatibility or a verified
Antigravity production contract.

## Remaining jobs

### F. Helium review triage — disposition and verification gates

The supplied review’s `D-01`–`D-08` and `U-01`–`U-09` themes are review input,
not automatically approved fixes. Use the existing A–E IDs for implementation;
the F gates prevent unverified claims from becoming requirements or blocking an
unrelated track.

- [ ] **P0 · F1. Verify runtime provenance and CVE/advisory claims**

  - Check the community Node runtime release and official Node.js advisories;
    verify Node, Git, and ripgrep hashes and provenance. Any CVE or upstream-bug
    claim remains pending until its primary source is checked.
  - Acceptance: source URLs, exact artifact hashes, and advisory dispositions
    are recorded. Do not change a runtime pin without that review.
  - Review result: GitHub release metadata, the community LFS pointer, official
    Node release/advisory sources, the ripgrep checksum asset, and
    `GHSA-3479-wg9c-498m` were checked on 2026-12-29. Node, Git, and ripgrep
    pins match publisher metadata; official and community Node Windows x64
    archive hashes differ. A raw ripgrep asset download was blocked by sandbox
    egress after its release-asset redirect; no archive bytes were retained.
    Independent archive re-hashing and the CVE-2026-143936 source discrepancy
    remain open; F1 is not closed.

- [ ] **P0 · F2. Verify ripgrep discovery, trust, and package paths**

  - Inspect `packages/core/src/tools/ripGrep.ts` and path resolution; test the
    staged binary and runtime fallback with spaces and non-ASCII paths. Do not
    weaken trust checks or assume a Windows 7 runtime download is safe.
  - Acceptance: focused tests prove which binary is used and that fallback is
    safe; path and provenance results are recorded.
  - Host result on 2026-12-29: focused ripgrep/path/executable suites passed **3
    files, 369 tests, 39 skipped**. A real-filesystem development-layout test
    selects the tracked Linux x64 binary; that binary reports ripgrep 13.0.0
    (rev `af6b6c543b`). Bundled native selection, trusted paths with
    spaces/non-ASCII characters, direct spawning, and `GrepTool` fallback are
    covered. Staged-package execution remains F5/B1; real target execution is
    deferred in the target-test section below, so F2 is not closed; see
    `porting.md` for path and provenance results.

- [ ] **P1 · F5. Audit PE files, Wine results, and package contents**

  - Audit every staged `.exe`/`.dll` for architecture and imports; inspect split
    chunks, WASM/assets, and licenses. Treat Wine results as supplementary, not
    as a substitute for Windows 7 target testing.
  - Acceptance: PE/hash/package audits and target results are recorded before
    claiming a verified portable package. Target results are deferred to **B3**
    in the target-test section below.
  - Host audit on 2026-12-29: static PE inspection covers the tracked ripgrep
    executable and two clipboardy fallback executables; hashes and imports are
    in the ignored local `.artifacts/reference/pe-audit.json`. An independent
    `objdump`/SHA-256 cross-check passed for all three entries (130, 128, and
    105 imports). The clipboardy files are dependency fallbacks and are not in
    the current host bundle. No staged package or target result is available;
    the third-party clipboard/PowerShell path remains under review.

- [ ] **P0 · F8. Keep track gates separate**

  - Windows 7 MVP: F1–F6 and A/B. Optional shell routing: E. Antigravity: C1–C7.
    F7 documentation applies to all tracks. A gate in one track does not block
    another unless explicitly approved.
  - Acceptance: each agent receives only its track prompt and reports its own
    target-environment limitations.

### A. Finish the Windows 7 implementation

- [ ] **P1 · A1. Review restart and memory arguments**

  - Review `getNodeMemoryArgs()`, supervisor relaunch, child environment, and
    `process.execArgv` preservation. Do not enable `GEMINI_CLI_NO_RELAUNCH`
    globally without an explicit restart-behavior decision.
  - Acceptance: restart tests prove no recursive relaunch, no lost Node
    arguments, and no regression on normal Windows versions.
  - Host result on 2026-12-29: process/relaunch/memory tests passed **3 files,
    88 tests, 1 skipped**, and the full script suite passed **20 files, 245
    tests**. `scripts/start.js` now uses `process.execPath` with direct helper
    and child invocation instead of literal `node`; the launcher version smoke
    test passed. Normal-Windows regression remains under A1; real Windows
    restart validation is in the deferred target-test section (B3); see
    `porting.md` for the exact scope.

- [ ] **P1 · A2. Complete the native-dependency audit**

  - Inspect the production bundle, dynamic imports, optional native modules,
    external executables, split chunks, WASM/assets, and license files.
  - Acceptance: unused native modules are excluded; every shipped executable has
    a recorded compatibility review and provenance.
  - Host audit on 2026-12-29: the current bundle has 424 files, zero symlinks,
    and no standalone native executable/library/WASM files. Focused PTY,
    keychain, and compatibility tests passed **4 files, 68 tests**, including
    guards against loading native PTY/keychain modules in compatibility mode.
    Dynamic loaders, embedded WASM payloads, and the third-party
    clipboard/PowerShell path still require staged-package review. The
    development launcher now initializes compatibility before its core-dependent
    subprocesses. License provenance also has a Pi license trailing-newline/hash
    mismatch; see `porting.md`, and keep the exact source revision under A2/F5
    review.

- [ ] **P1 · A3. Verify pinned downloads and runtime advisories**

  - Complete F1; verify Node, Git, ripgrep, and mintty/PortableGit hashes and
    staged paths against primary sources.
  - Acceptance: the builder fails closed on a missing or mismatched hash and
    does not silently substitute a newer incompatible tool.
  - Host result on 2026-12-29: the Windows 7 package suite passed **15 tests**,
    including missing-download, hash-mismatch, and valid-cache checks. A raw
    ripgrep asset download was blocked by sandbox egress after its redirect;
    independent archive downloads and staged-path verification remain open.

### B. Build and validate the portable package

- [ ] **P1 · B1. Run the package builder end to end**

  - Build the CLI bundle and produce the unpacked package and archive where
    tooling permits.
  - Acceptance: required files, licenses, launchers, checksums, and provenance
    are present; generated files remain under ignored `.artifacts/`.
  - Host implementation: the builder now prefers system `7z` and falls back to
    the pinned npm `7zip-bin`; focused package tests passed **1 file, 16
    tests**, the full script suite passed **20 files, 246 tests**, and
    syntax/source checks, the core build, and bundle generation passed. The full
    builder still stops at the Node download with curl SSL error 35 at
    `release-assets.githubusercontent.com`; no package or archive was produced.
    B1 remains open.

- [ ] **P1 · B4. Recheck update and security behavior**

  - Confirm automatic updates stay disabled before any update event is emitted.
  - Document the encrypted-file credential threat model separately from OS
    keychain/DPAPI guarantees; test restricted and non-ASCII user accounts. Any
    account testing that requires a Windows target is deferred to **B3** in the
    target-test section below.
  - Acceptance: updates require a reviewed rebuild and credentials use the
    existing encrypted storage fallback with its limitations documented.
  - Host result on 2026-12-29: update guards now suppress events and delayed
    messages in compatibility mode, and notification settings are checked before
    sandbox notices. `porting.md` separates the AES-256-GCM file fallback's
    derived-key/file-mode limitations from OS keychain/DPAPI guarantees. Focused
    update/keychain suites passed **5 files, 79 tests**, including a real
    encrypted-file round trip with non-ASCII strings. Real restricted/non-ASCII
    Windows account, profile ACL, and hardware tests remain deferred to **B3**;
    B4 remains open.

### C. Resolve and implement Antigravity support — separate track

These P0/P1 items gate only the Antigravity track, not the Windows 7 MVP. IDs
are stable labels: execute C6/C7 before the C5 integration gate.

- [ ] **P0 · C1. Obtain an authoritative contract**

  - Confirm the exact endpoint, authentication method/scopes, request and
    response schemas, streaming format, model identifiers, and supported
    operations.
  - The `gemma` and `agy-open-astra` reviews are third-party guidance, not
    official Google documentation. No credentials or tokens may be placed in
    chat or docs.

- [ ] **P0 · C2. Choose the integration path**

  - If the endpoint speaks the public Gemini API, reuse the existing `GATEWAY`
    path and add endpoint-specific tests/docs.
  - Evaluate a separate loopback adapter if isolation is preferred; it requires
    the same contract, streaming, and credential review and is not approved by
    this checklist.
  - If it uses the Antigravity internal RPC protocol, implement a separate
    native provider/authentication adapter only after approval; do not merely
    change `CODE_ASSIST_ENDPOINT` or `GOOGLE_GEMINI_BASE_URL`.

- [ ] **P1 · C3. Implement only the selected path**

  - For a native provider, cover project discovery, model cataloging, unary and
    SSE generation, cancellation, response conversion, errors, and credential
    redaction.
  - The per-session `/thinking low|high|default` command now sets Gemini 3
    `thinkingLevel` or Gemini 2.5 `thinkingBudget` for the selected Antigravity
    model; `default` removes the session override.
  - Manual chat compression now uses the selected Antigravity account model for
    both summary requests instead of a built-in Gemini compression alias.
  - Clipboard images saved by Gemini CLI are read as inline image data from the
    project-specific temp directory after realpath validation, rather than being
    passed through workspace file-ignore filtering.
  - Do not copy embedded OAuth client values or plain JSON token storage from
    the third-party references.

- [ ] **P0 · C6. Implement native grounding and its toggle**

  - Working-tree implementation detects the separate `googleSearch` utility
    request, sends `requestType: "web_search"` with server-side tool invocation
    reporting enabled, and tries account-advertised `webSearchModelIds` until a
    response includes grounding metadata. Missing models or grounding now fail
    explicitly instead of becoming “No information found.”
  - The search utility preserves grounding sources and search queries even if
    the provider returns no summary text.
  - Existing `tools.googleSearch` controls the utility and removes built-in
    Google Search declarations when disabled.
  - Focused host contract tests cover server-side invocation reporting,
    advertised-model fallback, missing grounding, and metadata-only output.
    Broader contract cases and Windows 7 retest remain required; no target
    result for this fix yet.
  - Preserve grounding metadata, source URLs, and citations; treat retrieved
    content as untrusted evidence. When disabled, remove the declaration and
    make no native search request. Never silently claim a fallback was native.
  - Keep `web_fetch`/`urlContext` separate; disabling Google Search does not
    disable URL-context retrieval.
  - Acceptance: the toggle controls the existing search tool and model-level
    Google Search declarations, and the future native provider path, with
    explicit provider/model capability behavior.

- [ ] **P1 · C7. Add grounding contract tests**

  - Mock unary/SSE search responses, metadata merging, citations, model
    selection, cancellation, toggle-off request suppression, and incompatible
    provider/model behavior.
  - Verify that search-only requests do not include local function declarations
    when the endpoint requires separation.
  - Acceptance: all tests use fake credentials and never contact Google.

- [ ] **P0 · C5. Run authorized integration tests**

  - With explicit authorization, test a real endpoint and then the Windows 7
    package. Include native grounding on and off when that provider is
    implemented. The Windows 7 package portion depends on **B3** in the deferred
    target-test section; the Antigravity contract and authorization gates remain
    separate.
  - Target smoke report on 2026-12-30: the user launched Gemini CLI on Pi-win7,
    authenticated with the local Antigravity token, used ordinary chat, and
    invoked GoogleSearch. The search utility displayed “No information found.”
    Source tracing found the provider always sent `requestType: "agent"` and
    ignored `webSearchModelIds`; the working tree now routes this request
    correctly, but the user must retest it. Do not mark C5 complete yet.
  - Acceptance: results and any account/endpoint limitations are recorded
    without logging secrets; disabled search makes no native search request.

### E. Windows 7 shell routing — optional separate track

This remains a separate track from the Windows 7 MVP. The user explicitly
requested selectable shells; the default remains unchanged. Target testing is
still required before claiming a shell works on Windows 7.

- [x] **P0 · E1. Approve the shell and tool boundary**

  - Decision: use a user-controlled settings enum; do not let the model select a
    shell. No separate GUI launcher is included in this change.
  - Acceptance met: shell choice does not bypass command policy or confirmation.

- [x] **P1 · E2. Implement a profile resolver without changing the default**

  - Added `tools.shell.type` and `tools.shell.gitInstallRoot`. `auto` preserves
    the existing behavior; Git Bash checks the configured Git for Windows root,
    then PATH. Existing shell execution and policy paths remain in use.
  - Host acceptance met: core shell tests and CLI settings tests pass; both
    package typechecks pass. No Windows 7 target result is implied.

- [ ] **P1 · E3. Add optional shell profiles only behind explicit
      configuration**

  - Host implementation now exposes cmd, PowerShell, and Git Bash behind the
    explicit setting. Git Bash has configured-root and PATH lookup. Complete
    explicit resolver/quoting coverage for each profile and clarify/test the
    missing-binary behavior before closing this item.
  - Do not use `-ExecutionPolicy Bypass`, global `chcp`, or unsafe verbatim
    argument handling.
  - Acceptance: resolver and quoting tests pass for every supported profile;
    Windows 7 execution remains under E6.

- [ ] **P1 · E4. Implement safe detached GUI launch handling**

  - Use a dedicated launch path with ignored or redirected stdio and appropriate
    detachment rather than globally changing `exit`/`close` handling.
  - Acceptance: GUI launches do not inherit pipes or hang execution, and process
    finalization is idempotent.

- [ ] **P1 · E5. Add compatibility-gated prompt guidance**

  - Update the actual prompt snippets/provider, gated by
    `isWindows7CompatibilityEnabled()`.
  - Acceptance: guidance states safe preferences and never encourages shell
    switching to evade policy.

### D. Handoff and release gates

- [ ] **P0 · D4. Do not mark later changes ready for merge yet**

  - Final review of later changes requires the applicable host checks plus real
    Windows 7 validation and, if implemented, authorized Antigravity integration
    testing. This does not undo the already-merged PR #1.

### Deferred real Windows 7 target tests

These items remain open and are intentionally deferred until a real Windows 7
SP1 x64 target environment is available. Host-side coding and syntax checks can
continue independently. Moving these entries does not close or waive them. The
optional E6 item remains part of the separate shell-routing track.

- [ ] **P1 · F3. Test Windows 7 ANSI, console, and Ink behavior**

  - Test `conhost` and mintty ANSI handling, keyboard/mouse input, resize, and
    background/theme behavior on the target. Shims and compatibility-layer
    settings are not proof of Ink/console compatibility.
  - Acceptance: target results and limitations are recorded; real Windows 7
    interactive validation remains a release gate.
  - Host review on 2026-12-29: package shim/launcher tests passed **2 files, 18
    tests**; CLI terminal capability, mouse, and theme tests passed **4 files,
    81 tests**. They cover ANSI conversion, size parsing, protocol cleanup, and
    theme behavior only. No conhost/mintty target result is available; F3
    remains open.

- [ ] **P1 · F4. Verify PowerShell, OS prerequisites, and TLS**

  - Run `verify.ps1` in the intended PowerShell version and establish whether
    PowerShell 2.0 support is actually required and achievable. Check Windows 7
    SP1 updates and Git/TLS configuration rather than assuming them.
  - Acceptance: script results, OS diagnostics, and TLS prerequisites are
    recorded; unsupported compatibility claims are removed.
  - Static review on 2026-12-29 found the existing verifier and documentation
    explicitly leave PowerShell 2.0 support unverified. This sandbox has no
    PowerShell/`pwsh`, Windows 7 target, or target TLS diagnostics, so F4
    remains open; no script execution or compatibility claim is inferred.

- [ ] **P1 · A4. Validate native-dependency reduction on Windows 7**

  - Keep the portable package's full-process and per-tool sandbox modes off by
    default; document how to enable them only after target validation.
  - Audit the C# sandbox helper and remaining native modules even while the
    portable defaults keep sandbox modes off. Do not claim that disabling
    sandbox removes Node from the CLI.
  - Acceptance: real Windows 7 startup and shell tests pass with the portable
    defaults, and any Node-free rewrite is treated as a separate approved port.

- [ ] **P1 · B2. Validate `verify.ps1` with the intended PowerShell**

  - The current environment has no PowerShell/`pwsh` runtime. Complete F4 rather
    than assuming PowerShell 2.0 compatibility; include its OS/TLS diagnostics.
  - Acceptance: the script parses and runs successfully in the intended
    PowerShell version, including its exit-code and file assertions.

- [ ] **P0 · B3. Test on real Windows 7 SP1 x64 hardware**

  - Test startup, authentication, a real model request, shell/Git/ripgrep,
    credential storage, local restart, and clean exit.
  - Test interactive typing, multiline input, modified keys, mouse scrolling,
    resize, colours, mintty/console behavior, and paths containing spaces or
    non-ASCII characters. Verify `conhost` output rather than assuming ANSI
    rendering works.
  - Acceptance: all target-machine checks pass, or limitations are documented
    and explicitly accepted. Modern Windows CI and compatibility-layer settings
    are not sufficient evidence.
  - First user smoke attempt on 2026-12-30: Pi-win7 Node v22.23.2 stopped during
    startup because `os.hostname()` returned `ENOSYS` in the footer. The footer
    and encrypted-file keychain now fall back to Windows `COMPUTERNAME`; this
    host-side fix is pushed on branch `test`, but must be retested on the
    target.
  - Follow-up user smoke on 2026-12-30: Gemini CLI launched, authenticated via
    Antigravity, and answered ordinary prompts on Pi-win7. The built-in
    GoogleSearch returned “No information found”; see C5/C6 for the diagnosis
    and code fix awaiting target retest.

- [ ] **P0 · E6. Validate every available shell on Windows 7, if this track is
      approved**

  - Test cmd, PowerShell 5.1, pwsh only when target support is proven, and Git
    Bash for quoting, Unicode, exit codes, abort, and GUI process lifetime.
  - Benchmark startup latency before choosing a new default.
  - Acceptance: target-machine results are recorded; no shell is claimed
    compatible from host tests alone.

## Agent handoff rules

1. Read [`porting.md`](porting.md) and the reference links in
   [`PAPERS.md`](PAPERS.md) before changing code.
2. Work from the pushed PR branch and preserve the existing change set.
3. Keep Windows 7 and Antigravity work independently testable.
4. Report exactly which checks ran and which target-environment checks remain.
5. Never claim Windows 7 support from static checks alone, and never use real
   credentials in tests, URLs, logs, or documentation.

### Short prompts for Arena.ai coding agents

Run these in the agent’s own Git/sandbox environment. They are intentionally
track-specific; no agent needs to repeat the whole handoff.

**Windows 7 verification track (F1–F6, A/B):**

> Inspect the pinned runtime, ripgrep resolution, PE imports, PowerShell
> verifier, and package contents. Run focused host tests and report exact
> commands and results. Leave Antigravity and shell-routing changes out of
> scope; real Windows 7 validation remains pending.

**Antigravity contract track (C1–C7):**

> Confirm the endpoint contract, then implement only the approved provider path
> with mocked unary/SSE and grounding tests. Use fake credentials and do not
> contact a live endpoint without authorization. Keep Windows 7 MVP changes
> separate.

**Optional shell-routing track (E1–E6):**

> Benchmark the existing shells and, only if approved, add explicit profiles
> without changing defaults or weakening command policy. Run resolver, quoting,
> lifecycle, and target tests; report all limitations.
