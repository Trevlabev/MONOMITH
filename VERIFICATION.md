# MONOMITH — verification and release evidence

## MON-00 baseline — 2026-12-12 ET
Source: [main baseline](https://github.com/Trevlabev/MONOMITH/commit/2e75e6a48fe9274cb0d26f409b5ce69c205212e0). Root and studio directory inspected; no AGENTS/spec/backlog/CI workflow in returned inventory. Old feature branch 0 ahead/2 behind baseline. Existing prototype 0.1-P, schema v1 unchanged. No production approval.
Direct git ls-remote failed DNS in local environment. Reconstructed exact model.js, model.test.mjs and package.json from connector text; all three git hash-object results matched repository blobs 1764b991ea56b002a2142c9ce7959ada32af1673, 6a6db8778bf4b855fa88f681419a51c00249b070, 3b05b95a7ab530e613ef9efba3188dda29245240 respectively. Node v22.16.0/npm 10.9.2: npm test (node --test model.test.mjs), exit 0, 2 pass/0 fail. This is exact-input model testing, not a full checkout or browser suite.
[Pages run 48868059557](https://github.com/Trevlabev/MONOMITH/actions/runs/48868059557), head baseline SHA, successful build/report/deploy jobs December 11 UTC. Jobs did not run application tests. Actual configuration not independently readable. Both public routes inaccessible via web inspection December 12; no live verification and no assertion of outage. Physical device/Procreate/creator acceptance unknown. Complete studio registry and approved assets not recovered. Rollback reference baseline SHA; no rollback drill.
This initialization is documentation-only; no runtime files/schema changes. Subsequent deployment evidence must identify actual source commit separately.

## Test contract
T01 domain: seven types, stable IDs, links/delete/relink, order, durations, invalid/duplicate input.
T02 persistence: invalid raw save recovery, quota, failed imports, backup, migration, project isolation and concurrent tabs.
T03 imagery: raster formats, MIME/signature/decode bounds, ratio, pointer cancellation, stale async, export-after-decode, original unchanged.
T04 timeline: empty/single/multiple, exact boundaries, play/seek/end/gaps, cancellation and timer cleanup.
T05 interchange: supported/unsupported Fountain, Unicode, CSV formula injection, manifest hashes, print/export.
T06 browser: root and studio from root/subpath; assets/modules, no unintended network, keyboard/touch/focus, 1366x900/820x1180/390x844, reload.
T07 audio/animatic: codecs, sync/drift, trim/mute/seek, cancellation, actual artifact player.
T08 privacy/security: text rendering, bounded assets, no active content, synthetic fixtures, no leaks.
T09 physical: target iPad/Safari, Pencil, Procreate; model/OS/browser and feedback.
T10 release: exact commit, CI, provider identity, live revision/routes, rollback, creator acceptance and founder authorization.

Before each commit record exact commands, versions, exits, relevant counts, diff review, backup and rollback reference. Source/locally tested/CI/deployed/live/physical/creator/production are separate fields. Failed gates cannot be bypassed. Prefer tested forward fix or normal revert of own coherent commit, never force-push. Code rollback is not data rollback. Production is reserved.

## MON-02A — 2026-12-12 ET
MON-00 Pages run [49055986562](https://github.com/Trevlabev/MONOMITH/actions/runs/49055986562) completed successfully for 3079e0857a3a40aab50cc4949e08b78b8be03b08; actual live runtime not verified. Added seven model test groups, preserving both originals. Node v22.16.0, npm 10.9.2, npm test exit 0: 9 pass, 0 fail, 0 skipped. Exact locally tested test blob 90c8d27d0df577c7a4666645dd0e9ce8866afae8; model and package unchanged. Domain JSON round-trip, seven types, Unicode, global identity, unresolved multi-links, reorder boundaries, independent cue timing, invalid/bounded fields, annotation coordinates and raster envelope. Syntax-only raster test intentionally not a decoded image. No app behavior, storage recovery, actual image decode, browser, CI application tests or physical acceptance claimed. MON-02B remains required. No runtime/schema changes; rollback reference MON-00 commit.
