# MONOMITH — canonical development backlog

Adopted December 12, 2026 from the project handoff MON-00–19. Dependencies are hard unless reconciled explicitly. A routine, B guarded, C reserved. Status is not release qualification; see VERIFICATION. P0 safety/baseline before P1 workflow; independent ready work may proceed when provider/device evidence is unavailable.

| ID | Depends | Status | Work and acceptance | Authority |
|---|---|---|---|---|
| MON-00 | — | Governance/baseline recorded; external source gaps open | Inventory, reconcile requirements, canonical records, baseline evidence | A |
| MON-01 | 00 | Partial: static routes passed; live inspection blocked | Root/studio subpath, modules/assets, revision marker, existing Pages only; verify both live routes | A/C provider |
| MON-02 | 00 | CI qualified: baseline 9 domain, 4 static, 4 browser groups | Domain, links, timing, persistence/import/export, responsive browser smoke; justified ordinary CI only | A |
| MON-03 | 02 | CI-qualified: MON-03A/B/C1/C2; multitab transaction deferred to MON-05 | Recover invalid raw saves, dirty status, validate before replace, quota backup, stale decode/export, bounds/cancel; no loss on rejected input | A |
| MON-04 | 03 | CI-qualified: MON-04A–D; durable revision storage deferred to MON-05 | Domain commands, undo/redo, deletion/relink and revisions; IDs preserved | A |
| MON-05 | 04 | Partial: MON-05A/B CI-qualified; MON-05C inactive verified legacy-copy workflow locally tested, native CI pending | Multi-project library, binary assets, versioned migration/portable package; legacy round-trip, interrupted transaction, quota and concurrency | B |
| MON-06 | 04 | Partial: four-mode shell and recovery-menu repair CI-qualified; remaining accessibility/manual acceptance open | Responsive workbench, navigation, keyboard/touch, focus and accessible states; desktop 1366x900/tablet 820x1180/phone 390x844 | A |
| MON-07 | 04,06 | Partial: derived scene outline/cards; full scene editing, search, Fountain and print pending | Scene grouping, outline/search, semantic script editing, Fountain and print; documented grammar, loss/fidelity tests | A |
| MON-08 | 05,06,07 | Planned | Grid, shot scale/angle/motion/intent, framing, reusable assets, link navigation, frame export; 2+ scenes/8+ shots round-trip | A |
| MON-09 | 08 | Planned | Printable boards, shot CSV, manifest, notes/attribution; correct IDs/text/ratio/duration offline | A |
| MON-10 | 05,08 | Planned | Explicit timebase, playback/seek/gaps/tracks/audio; deterministic timing, sync, decode, cancellation | A/B |
| MON-11 | 10 | Planned | Local animatic feasibility/export; playable artifact, duration/audio verified; image sequence + cue sheet fallback labelled | B |
| MON-12 | 07,08 | Planned | Narrative graph, typed relations, cross-navigation; restore graph, unresolved edges and two story structures | A/B |
| MON-13 | 09,12 | Planned | Scene breakdown, cast/location/props, readiness and dependencies; accurate derivation and preserved overrides | A |
| MON-14 | 12 | Planned | Revision diff, continuity checks, review notes/explicit exceptions; evidence IDs, dismissal persists, no unsolicited rewrite | A |
| MON-15 | 05,08 | Planned | Raster exchange and reviewed INKLITH adapter; versioned fixture round-trip, rights, original preservation; physical Procreate separate | B |
| MON-16 | 15 | Planned | Layers/transforms/grouping/framing/annotation/pressure; non-destructive, keyboard/touch and separate physical gate | B |
| MON-17 | 12,14 | Planned | Manuscript and richer story structures; shared IDs and exports across document types | A/B |
| MON-18 | 09,11,13,14 | Planned | Independent integrated alpha audit, onboarding, performance/resource budgets, rollback, accessibility and creator packet; release approval separate | A/C |
| MON-19 | 18 | Deferred | Optional AI, Lorelock/Proofline and collaboration design proposals; separate privacy/cost/permission approval before implementation | C |

Next independent increment: Qualify MON-05C native exact-copy/readback, raster and source-conflict tests; then MON-05D library interface and guarded storage activation. Activation requires verified backup, stale-client handling, dirty/save serialization and explicit recovery/export behavior; copy success alone never authorizes cutover. No activation until independent migration/rollback/legacy preservation checks; MON-06/07 independent ready work remains available. Durable revision storage is a guarded follow-on to MON-05, richer diff/review to MON-14. Reconcile studio portfolio pointer against current studio repository; inspect live routes independently. Atomic multi-tab transactions remain MON-05. MON-01 live verification remains open. Do not represent tests added as executed until evidence exists. Update this table, not the historical handoff.
