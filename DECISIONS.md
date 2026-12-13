# MONOMITH — decisions and risks

2026-12-12 ET, continuation authorization. Baseline 2e75e6a48fe9274cb0d26f409b5ce69c205212e0.
- D01 accepted: main canonical, ordinary tested increments, no unauthorized branch creation.
- D02 accepted: existing public Pages development preview, no production release. README later preview authorization supersedes older initialization no-deployment wording.
- D03 accepted: original synthetic public fixtures only, private creative material stays external.
- D04 recovered direction: filmmaking/writing flagship with PARALLAX; no DAW scope or assumed approval.
- D05 adopted execution priority: reliable manual script-to-board-to-export first; optional AI later.
- D06 adopted approach: incremental modularization, no replacement implementation. IndexedDB remains a candidate, not adopted migration.
- D07 adopted bounded autonomous execution and checkpoint under founder authorization.
- D08 optional continuity/graph/interoperability; no enforced hero's journey. Proposed eight-workspace shell not a final visual design.
- D09 retain old feature branch; comparison shows 0 ahead/2 behind baseline main. No deletion.

## Open risks (source findings, not reproduced browser defects)
B01 P0 invalid saved document may be overwritten by editable fallback. B02 P0 quota/single localStorage record, no transactional recovery. B03 P0 JSON image validation does not decode dimensions. B04 P1 stale asynchronous image and export-before-decode risk. B05 P1 seconds/interval timing and trailing audio gaps need semantics and tests. B06 sparse regression, physical devices unverified. B07 provider workflow recovered at baseline but live inspection unavailable. Actual Pages settings, approved assets, full studio registry and PARALLAX workflow acceptance unknown. No private asset recovery or reuse attempted. Resolve or retain explicit blocker; do not infer approval.

- D10 (2026-12-12): MON-02B introduces independent regression CI only, using public standard GitHub-hosted Ubuntu runner with a public-repository guard, ten-minute limit, read-only contents permissions, pinned official checkout v4.2.2 commit and dev-only Playwright 1.57.0 (Apache-2.0 package metadata verified). No paid runners, secrets, storage artifacts, deployment permissions or Pages configuration changes. [Public standard runner billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions). Browser local navigation blocked by administrator policy; CI qualification pending. No functional change depends on this unqualified harness.

- D11 (2026-12-12): MON-03A uses fail-closed storage session adapter with original v1 key. Invalid or unreadable initial storage locks saving for the session; raw invalid text export and working-draft JSON export remain available. No automatic recovery overwrite or new backup key. Failed writes retain prior storage and show persistent dirty status with retry; observed external changes lock saving. This is not atomic concurrency; explicit recovery/replacement, dirty-draft protection and durable transactions remain subsequent increments. Local storage/UI-double tests passed; CI browser qualification pending. B01/B02 partially mitigated, B03/B04 open.

- D12 (2026-12-12): MON-03B verifies creator-reselected local backup contents instead of storing a second potentially quota-exceeding copy. No new storage key. Recovery requires exact original proof and explicit import/confirmation; dirty draft replacement requires exact current draft proof; new edits invalidate proof. Save validated candidate before swapping active workspace, and discard stale asynchronous JSON reads. A malformed string that cannot round-trip through UTF-8 export is fail-closed. Clean saved workspace replacement retains existing backup reminder and confirmation. Structural validation only; raster/async pointer hardening and atomic multi-tab transactions remain open. MON-03A CI-qualified; MON-03B local tests passed, browser CI pending.

- D13 (2026-12-12): MON-03C split into C1 raster admission and render readiness, C2 pointer and fidelity/race qualification. Use bounded PNG/JPEG/WebP header checks and native decode, preserve original bytes; structural v1 unchanged. Native decoder is trusted browser infrastructure, not a complete adversarial codec sandbox. On invalid legacy artwork retain data, do not export placeholder as completed frame. Superseded board/import callbacks cannot apply results. C1 local tests pass, browser CI pending; C2 and full multi-tab transaction remain open.
