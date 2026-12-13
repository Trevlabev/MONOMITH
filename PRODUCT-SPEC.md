# MONOMITH — product specification

Initial candidate 0.1-P; product scope, not a claim of implementation. Connected creative project from idea through writing, narrative structure, linked boards, audiovisual sequencing and production packages. GreenKappa Labs with PARALLAX creative input. Founder controls production and scope; no presumed creative acceptance. Existing tagline remains unchanged.

## Requirements
IDs recovered from December 12 requirements register. S = observed source baseline, P = planned, U = unverified. Implementation progress is tracked only in BACKLOG.

| ID | Requirement | Baseline | Priority | Acceptance |
|---|---|---|---|---|
| R01 | Semantic screenplay blocks | S | P0 | All seven types; stable IDs through edit/reorder/reload |
| R02 | Many-to-many shot links | S | P0 | Round-trip links; unresolved deletion; explicit relink |
| R03 | Raster import and annotation | S | P0 | Original unchanged; bounded decode, normalized ink, undo |
| R04 | Ratios, blocking, PNG | S | P0 | Correct ratio and composition on export |
| R05 | Picture timing and preview | S | P0 | Deterministic seek, replay, gap/end; no stale render |
| R06 | Independent cue metadata | S | P0 | Timings and links survive shot reorder |
| R07 | JSON and local save | S | P0 | Reject invalid input without loss; recover quota failure |
| R08 | Landing and studio preview | S/U | P0 | Both routes and assets load verified revision |
| R09 | Durable local project library | P | P0 | v1 migration, isolation, backup, reload and quota tests |
| R10 | Undo/redo and dirty status | P | P0 | Reversible edits; failed write never claims saved |
| R11 | Scene outline/search | P | P1 | Group and navigate without changing IDs |
| R12 | Fountain and script export | P | P1 | Document supported grammar, flag losses, round-trip |
| R13 | Board grid and shot metadata | P | P1 | Select/reorder; scale/angle/movement/intent; keyboard/touch |
| R14 | Production export package | P | P1 | Printable boards, CSV and manifest with attribution |
| R15 | Timeline and actual audio | P | P1 | Local decode, trim, offset, mute, seek and sync |
| R16 | Animatic | P | P1 | Actual playable artifact, verified timing and audio; honest fallback |
| R17 | Typed narrative graph | P | P1 | Characters/places/beats/arcs; CRUD, links and unresolved states |
| R18 | Production breakdown | P | P1 | Derive summaries; preserve manual overrides and manifest |
| R19 | Continuity/review | P | P2 | Evidence-linked deterministic findings; exceptions; no rewriting |
| R20 | INKLITH interoperability | P | P2 | Reviewed rights and compatible versioned adapter, no fork |
| R21 | Flattened Procreate exchange | S/U | P1 | Physical raster round-trip, aspect and fidelity |
| R22 | Layered composition/Pencil | P | P2 | Non-destructive transforms; physical stylus and alternatives |
| R23 | Manuscript and general writing | P | P2 | Typed documents share entities without corruption |
| R24 | Optional AI | P | P3 | Separate approval, consent, budget, provenance and review |
| R25 | Optional Lorelock/Proofline | P | P3 | Versioned interchange, core independent |
| R26 | Privacy/security/accessibility | S partial | P0 | Synthetic fixtures, bounded inputs, no uploads, keyboard/touch |
| R27 | Private collaboration | P | P3 | Separate approved security/access model |
| R28 | Production qualification | P | P0 gate | CI, runtime, rollback, creator and founder approval |

Manual creation and export is the first useful product. Story structure is author-defined (no mandatory monomyth); authored order, fictional chronology and sequence order are distinct. Shot scale, angle, motion and intent are editable metadata. Human text and intentional ambiguity are authoritative. Audio is for preproduction, not a DAW; no full NLE, ERP, forced AI, cloud, Procreate replacement or duplicate INKLITH. Candidate workspaces: Write, Structure, Storyboard, Sequence, Produce, Review, Assets and Overview. Physical iPad/Pencil/Procreate acceptance separate. Research optional integrations only until separately authorized.
