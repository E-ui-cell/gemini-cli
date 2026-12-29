# Porting TODO — prioritized jobs

**Reference papers:** [`PAPERS.md`](PAPERS.md) contains the curated source and
documentation links. Read [`porting.md`](porting.md) for the high-level scope
and technical handoff, and [`README.md`](README.md) for the document map.

**Purpose:** detailed checklist for the experimental Windows 7 port and the
Antigravity endpoint work on this branch.

**Priority key:**

- **P0 — gate:** required before external handoff or any support/merge claim.
- **P1 — next:** implementation and validation work.
- **P2 — follow-up:** documentation and polish after behavior is stable.

Start with the P0 items that unblock the next agent. P1 jobs can proceed in
parallel; P2 jobs should not delay a necessary safety or validation fix.

**Status:** experimental work in progress. Source changes were uncommitted when
this checklist was created. Commit and push the branch before giving it to
another agent or expecting a fresh clone to contain it.

## Present in the working tree — not a validation claim

- Windows NT 6.1 detection, compatibility overrides, and guarded OS release
  lookups.
- `child_process` shell fallback, encrypted file credential fallback, and
  disabled automatic updates in compatibility mode.
- Portable-package scaffolding, launchers, terminal shims, provenance, and
  licenses under `scripts/win7/`.
- Initial Windows 7 documentation and the agent handoff in `porting.md`.
- Source-level review of third-party Antigravity implementations in `gemma` and
  `agy-open-astra`.
- Portable Windows 7 settings disable full-process and per-tool sandboxing by
  default; normal Windows settings are unchanged.
- `tools.googleSearch` toggles the existing `google_web_search` tool and removes
  built-in Google Search declarations from resolved model configurations when
  disabled. Native Antigravity chat grounding is not implemented.

These items do **not** establish Windows 7 compatibility or a verified
Antigravity production contract.

## Remaining jobs

### A. Finish the Windows 7 implementation

- [ ] **P1 · A1. Review restart and memory arguments**

  - Review `getNodeMemoryArgs()`, supervisor relaunch, child environment, and
    `process.execArgv` preservation.
  - Acceptance: restart tests prove no recursive relaunch, no lost Node
    arguments, and no regression on normal Windows versions.

- [ ] **P1 · A2. Complete the native-dependency audit**

  - Inspect the production bundle, dynamic imports, optional native modules, and
    external executables.
  - Acceptance: unused native modules are excluded; every shipped executable has
    a recorded compatibility review and provenance.

- [ ] **P1 · A3. Verify pinned downloads**

  - Verify Node, Git, ripgrep, and mintty/PortableGit hashes and staged paths.
  - Acceptance: the builder fails closed on a missing or mismatched hash and
    does not silently substitute a newer incompatible tool.

- [ ] **P1 · A4. Validate native-dependency reduction on Windows 7**

  - Keep the portable package's full-process and per-tool sandbox modes off by
    default; document how to enable them only after target validation.
  - Audit the C# sandbox helper and remaining native modules. Do not claim that
    disabling sandbox removes Node from the CLI.
  - Acceptance: real Windows 7 startup and shell tests pass with the portable
    defaults, and any Node-free rewrite is treated as a separate approved port.

### B. Build and validate the portable package

- [ ] **P1 · B1. Run the package builder end to end**

  - Build the CLI bundle and produce the unpacked package and archive where
    tooling permits.
  - Acceptance: required files, licenses, launchers, checksums, and provenance
    are present; generated files remain under ignored `.artifacts/`.

- [ ] **P1 · B2. Validate `verify.ps1` with PowerShell**

  - The current environment has no PowerShell/`pwsh` runtime.
  - Acceptance: the script parses and runs successfully in the intended
    PowerShell version, including its exit-code and file assertions.

- [ ] **P0 · B3. Test on real Windows 7 SP1 x64 hardware**

  - Test startup, authentication, a real model request, shell/Git/ripgrep,
    credential storage, local restart, and clean exit.
  - Test interactive typing, multiline input, modified keys, mouse scrolling,
    resize, colours, and mintty/console behavior.
  - Acceptance: all target-machine checks pass, or limitations are documented
    and explicitly accepted. Modern Windows CI and compatibility-layer settings
    are not sufficient evidence.

- [ ] **P1 · B4. Recheck update and security behavior**

  - Confirm automatic updates stay disabled in compatibility mode.
  - Acceptance: updates require a reviewed rebuild and credentials use the
    existing encrypted storage fallback.

### C. Resolve and implement Antigravity support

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
  - If it uses the Antigravity internal RPC protocol, implement a separate
    native provider/authentication adapter; do not merely change
    `CODE_ASSIST_ENDPOINT` or `GOOGLE_GEMINI_BASE_URL`.

- [ ] **P1 · C3. Implement only the selected path**

  - For a native provider, cover project discovery, model cataloging, unary and
    SSE generation, cancellation, response conversion, errors, and credential
    redaction.
  - Do not copy embedded OAuth client values or plain JSON token storage from
    the third-party references.

- [ ] **P1 · C4. Add contract tests before live testing**

  - Use mocked HTTP/SSE tests for URLs, headers, envelopes, wrapped and
    top-level responses, fragmented tool calls, retries, malformed data,
    cancellation, and model aliases.
  - Acceptance: tests use fake credentials and never contact a real service.

- [ ] **P0 · C6. Implement native grounding and its toggle**

  - Make native Google Search the preferred research path for a compatible
    Antigravity provider/model when `tools.googleSearch` is enabled.
  - Use a separate search-only request and `requestType: "web_search"` where the
    endpoint cannot mix built-in Search with function declarations. Honor the
    account-advertised `webSearchModelIds` instead of inventing a fixed catalog.
  - Preserve grounding metadata, source URLs, and citations; treat retrieved
    content as untrusted evidence. When disabled, remove the declaration and
    make no native search request. Never silently claim a fallback was native.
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
    implemented.
  - Acceptance: results and any account/endpoint limitations are recorded
    without logging secrets; disabled search makes no native search request.

### E. Windows 7 shell routing — draft review

- [ ] **P0 · E1. Approve the shell and tool boundary**

  - Decide between server-controlled shell profiles and an LLM-selectable enum,
    and whether a separate structured GUI launcher is needed.
  - Acceptance: the security decision is recorded; the model cannot select
    arbitrary shells to bypass command policy or confirmation.

- [ ] **P1 · E2. Implement a profile resolver without changing the default**

  - Preserve the existing PowerShell/pwsh default and all sandbox, environment,
    output, and lifecycle behavior.
  - Prefer direct executable-plus-argument spawning for simple commands where
    possible.
  - Acceptance: existing callers and tests remain compatible.

- [ ] **P1 · E3. Add optional shell profiles only behind explicit
      configuration**

  - Resolve cmd, PowerShell 5.1, pwsh, and bundled/system Git Bash with explicit
    missing-binary fallbacks.
  - Do not use `-ExecutionPolicy Bypass`, global `chcp`, or unsafe verbatim
    argument handling.
  - Acceptance: resolver and quoting tests pass for every supported profile.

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

- [ ] **P0 · E6. Validate every available shell on Windows 7**

  - Test cmd, PowerShell 5.1, pwsh when supported, and Git Bash for quoting,
    Unicode, exit codes, abort, and GUI process lifetime.
  - Benchmark startup latency before choosing a new default.
  - Acceptance: target-machine results are recorded; no shell is claimed
    compatible from host tests alone.

### D. Handoff and release gates

- [ ] **P1 · D1. Run final host checks**

  - Focused toggle/model/search tests, CLI config tests, package tests, ESLint,
    core/CLI type checks, schema/docs checks, bundle/version smoke, package
    source checks, and `git diff --check` pass.
  - A full core config suite attempt timed out in initialization tests. Rerun
    the relevant complete suites after the remaining edits before closing this
    gate.

- [ ] **P2 · D2. Update the documentation status**

  - Keep `README.md`, `porting.md`, `PAPERS.md`, and this checklist accurate
    about what is implemented and what remains unverified.

- [ ] **P0 · D3. Commit, push, and open a draft PR**

  - Commit all intended files on `arena/2a4dc640-gemini-cli` and push that
    branch.
  - Open a draft PR to `main` with the test results and remaining validation
    gates.
  - Give another agent the PR URL and exact commit SHA; instruct it to work from
    the PR branch rather than restarting from `main`.

- [ ] **P0 · D4. Do not mark ready for merge yet**

  - Final review requires the applicable host checks plus real Windows 7
    validation and, if implemented, authorized Antigravity integration testing.

## Agent handoff rules

1. Read [`porting.md`](porting.md) and the reference links in
   [`PAPERS.md`](PAPERS.md) before changing code.
2. Work from the pushed PR branch and preserve the existing change set.
3. Keep Windows 7 and Antigravity work independently testable.
4. Report exactly which checks ran and which target-environment checks remain.
5. Never claim Windows 7 support from static checks alone, and never use real
   credentials in tests, URLs, logs, or documentation.
