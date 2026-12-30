# Reference papers

**Purpose:** curated reference material for the experimental Windows 7 port and
Antigravity endpoint work.

**Document map:** [`README.md`](README.md) explains the document roles,
[`porting.md`](porting.md) describes what we are doing and implementing, and
[`TODO.md`](TODO.md) contains the prioritized job checklist.

**How to read this index:** official documentation describes supported behavior;
third-party repositories are implementation references only. Neither source
proves Windows 7 compatibility or current Antigravity account access. No live
Antigravity requests were made during the source review.

## Review status and evidence policy

- GitHub reports PR #1 as **merged** in merge commit `fe10d3b` (`ceccb8a` is the
  PR head), and follow-up PR #2 as **merged** in merge commit
  `80939c648ff32b230d8cb7ca719ec9714efad52b`.
- The supplied Helium review’s `D-01`–`D-08` and `U-01`–`U-09` themes are triage
  input, not independent evidence. External CVE, upstream-issue, OS/KB, and
  platform claims remain pending primary-source or target-environment
  verification.
- [`TODO.md`](TODO.md) records the F1–F8 dispositions and acceptance criteria.
  Windows 7 MVP, optional shell routing, and Antigravity are separate tracks;
  one track’s gate does not automatically block another.
- This reference update does not approve a provider, proxy, or live Antigravity
  integration.

## Runtime provenance sources reviewed on 2026-12-29

- [Official Node 22.24.0 security release](https://nodejs.org/en/blog/release/v22.24.0/)
  and
  [December 2026 advisory](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases)
- [GitHub Advisory Database `GHSA-3479-wg9c-498m`](https://github.com/github/advisory-database/blob/main/advisories/unreviewed/2026/12/GHSA-3479-wg9c-498m/GHSA-3479-wg9c-498m.json)
  (alias `CVE-2026-143936`)
- [Community Node v22.24.0 release](https://github.com/DeftKing/nodejs-win7/releases/tag/v22.24.0)
- [PortableGit v2.46.2.windows.1 release notes](https://github.com/git-for-windows/git/releases/tag/v2.46.2.windows.1)
- [ripgrep 14.1.0 release](https://github.com/BurntSushi/ripgrep/releases/tag/14.1.0)
  and its
  [Windows checksum asset](https://github.com/BurntSushi/ripgrep/releases/download/14.1.0/ripgrep-14.1.0-x86_64-pc-windows-msvc.zip.sha256)
- [ripgrep issue #2690](https://github.com/BurntSushi/ripgrep/issues/2690),
  closed as completed and addressed by the 14.1.0 release notes

The metadata hashes agree with the builder pins, but the component archives were
not independently downloaded and re-hashed. The official Node.js SHASUMS and
community Windows 7 archive have different hashes, so metadata agreement does
not prove identical bytes or fix level. The Node advisory/GHSA and 22.24.0
release notes disagree about the Node 22.x impact of CVE-2026-143936; that
discrepancy and the complete advisory disposition are recorded in
[`porting.md`](porting.md). The Pi license trailing-newline/hash mismatch is
also recorded there for A2/F5 review. These sources do not establish Windows 7
compatibility.

## Windows 7 and the Pi port

- [Pi Windows 7 notes](https://github.com/misakano7545/pi-win7/blob/main/.pi/skills/win7.md)
  — runtime, terminal, native-dependency, and real-hardware testing guidance.
- [Pi portable package repository](https://github.com/misakano7545/pi-win7) —
  the reference port used for the Windows 7 strategy.
- [Local Windows 7 guide](docs/get-started/windows-7.md) — experimental status
  and target-machine limitations.
- [Local package guide](scripts/win7/README.md) — builder, provenance,
  launchers, hashes, and package contents.

## Antigravity official documentation

- [Gemini API setup](https://antigravity.google/docs/gemini-api/) — `agy`
  API-key and custom Gemini-compatible endpoint configuration.
- [Antigravity authentication](https://antigravity.google/docs/install/) —
  account, OAuth, ADC, and CLI authentication documentation.

These documents concern `agy`; they do not by themselves define a native Gemini
CLI provider contract.

## Third-party implementation references

The following commit-pinned reviews are guidance, not official Google
documentation:

- [`gemma` at `45cc617`](https://github.com/E-ui-cell/gemma/tree/45cc617325a141a14bf9bca6979838db6b4f560d)
  — PowerShell coding agent with a dedicated Antigravity provider.
- [`agy-open-astra` at `f6e08df`](https://github.com/E-ui-cell/agy-open-astra/tree/f6e08df1317be7979fc13fbab57f546d008a5b69)
  — independent Go implementation of an Antigravity-compatible workflow.

### Source files for follow-up

- [Gemma Antigravity provider](https://github.com/E-ui-cell/gemma/blob/45cc617325a141a14bf9bca6979838db6b4f560d/providers/Antigravity.ps1)
- [Gemma request and SSE loop](https://github.com/E-ui-cell/gemma/blob/45cc617325a141a14bf9bca6979838db6b4f560d/agent/Turn.ps1)
- [Agy-open-astra OAuth](https://github.com/E-ui-cell/agy-open-astra/blob/f6e08df1317be7979fc13fbab57f546d008a5b69/internal/auth/oauth.go)
- [Agy-open-astra client and project discovery](https://github.com/E-ui-cell/agy-open-astra/blob/f6e08df1317be7979fc13fbab57f546d008a5b69/internal/gemini/client.go)
- [Agy-open-astra SSE implementation](https://github.com/E-ui-cell/agy-open-astra/blob/f6e08df1317be7979fc13fbab57f546d008a5b69/internal/gemini/stream.go)
- [Agy-open-astra model catalog](https://github.com/E-ui-cell/agy-open-astra/blob/f6e08df1317be7979fc13fbab57f546d008a5b69/internal/gemini/models.go)
- [Agy-open-astra client contract tests](https://github.com/E-ui-cell/agy-open-astra/blob/f6e08df1317be7979fc13fbab57f546d008a5b69/internal/gemini/client_test.go)
- [Agy-open-astra stream contract tests](https://github.com/E-ui-cell/agy-open-astra/blob/f6e08df1317be7979fc13fbab57f546d008a5b69/internal/gemini/stream_test.go)
- [Agy-open-astra Google Search grounding](https://github.com/E-ui-cell/agy-open-astra/blob/f6e08df1317be7979fc13fbab57f546d008a5b69/internal/agent/google_search_grounding.go)
- [Agy-open-astra grounding types and metadata](https://github.com/E-ui-cell/agy-open-astra/blob/f6e08df1317be7979fc13fbab57f546d008a5b69/internal/gemini/grounding.go)
- [Agy-open-astra search-mode configuration](https://github.com/E-ui-cell/agy-open-astra/blob/f6e08df1317be7979fc13fbab57f546d008a5b69/internal/config/config.go)
- [Gemma grounding/search review](https://github.com/E-ui-cell/gemma/blob/45cc617325a141a14bf9bca6979838db6b4f560d/review-grounding.md)

## Safety and status

- The working tree contains a native Antigravity provider draft and account
  model selection wiring. This reference index does not establish an
  authoritative protocol contract or approve a live request.
- Do not copy embedded OAuth client values or plain JSON token storage from the
  third-party references.
- Do not put API keys, OAuth tokens, or other credentials in chat,
  documentation, URLs, logs, or tests.
- Static checks and third-party source reviews do not replace real Windows 7
  hardware validation or authorized live endpoint testing.
