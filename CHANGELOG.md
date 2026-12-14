# MONOMITH — changelog

## 0.1-P — development candidate
Existing linked screenplay/storyboard, picture timeline, audio cue metadata, raster/ink, PNG and JSON prototype preserved. December 12, 2026: MON-00 governance, product scope, architecture, canonical backlog and verification record initialized. No functional or schema changes in this documentation increment. See VERIFICATION for exact evidence; no production release.

- MON-02A: expanded model regression suite from 2 to 9 passing test groups; no runtime changes. Browser/persistence coverage remains pending.

- MON-02B: added four passing static test groups and separate browser regression harness/CI; browser qualification pending. No runtime or schema change.

- MON-03A: locally tested fail-closed v1 storage, original recovery export, persistent save state, quota retry, unload warning and observed-conflict guard. Added six storage and two app wiring test groups plus two browser tests awaiting CI. No schema change.

- MON-03B: guarded new/import replacement, exact local backup verification for recovery and dirty drafts, explicit restore, save-before-swap, stale JSON read protection; 24 Node groups and four static groups pass locally. MON-03A CI-qualified; two new browser tests pending CI.

- MON-03C1: shared raster validation for direct/embedded artwork, exact bytes, pre/post-decode bounds, stale callback guards and render-ready PNG export. 30 Node and four static groups pass locally; native browser regression pending. MON-03B CI-qualified.

- MON-03C2: pointer-owned transient ink, cancellation, concurrent-save isolation and stale export suppression; 35 Node and four static groups pass locally. Added two native browser tests for pixel fidelity and stale callbacks; CI pending. MON-03C1 CI-qualified.

- MON-04A: bounded session-wide undo/redo controls, protected redo branches, preserved IDs/links/artwork and dirty-draft handling. 44 Node and four static groups pass locally; two new browser groups pending CI. MON-03C2 CI-qualified.

- Creative Atelier development preview: four-mode workspace, focus writing, derived scene outline and cards, linked cross-navigation, chronological sequence list, grouped writing history, explicit relationship repairs, accessible controls, cinematic editorial styling and matching product landing. 56 Node and four static groups passed locally; native browser qualification pending. No schema or storage-key changes. MON-04A CI-qualified.

- MON-ATELIER-R1: fix project-file menu obstructing Retry saving; in-flow responsive disclosure, additional existing browser assertions for layout and recovery. Local 56 Node/4 static passed; native qualification pending.

- MON-04D: direct session revision navigation with current-state labels, title and entity counts, safe stale-selection rejection and existing save guard. 59 Node and 4 static groups passed locally; 19 native browser methods pending CI. MON-ATELIER-R1 CI-qualified.

- MON-05A: inactive pure library record contract and guarded create/copy/save planning, exact v1 source preservation and explicit revision conflicts. Seven new Node groups passed locally against matching model dependency. No active backend or schema changes. MON-04D CI-qualified.

- MON-05B: inactive native IndexedDB adapter with transaction-complete acknowledgement, stale-write protection, cancellation and explicit error states. Four local adapter wiring tests passed; isolated native transaction test pending CI. MON-05A CI-qualified.

- MON-05C: inactive verified legacy copy with exact backup, native raster validation, independent readback and explicit source-conflict handling. Seven local tests passed; native test pending CI. MON-05B CI-qualified. No migration activation.
