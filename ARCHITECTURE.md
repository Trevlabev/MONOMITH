# MONOMITH — architecture and invariants

Baseline: static HTML/CSS/native ES modules. Landing index.html; studio/index.html references app.js and style.css one level up. model.js exports sample, valid, timing, missing, move. app.js currently owns mutable state, DOM, localStorage, canvas and preview. No runtime dependencies. v1 key monomith.prototype.v1; never remove without tested recovery.
v1: {version:1,title,blocks,shots,cues}. Block {id,type,text}; types heading, action, character, dialogue, parenthetical, transition, note. Shot {id,title,links,duration,ratio,preset,image,notes,strokes}. Cue {id,title,links,start,duration}. IDs globally unique, missing block links intentionally retained. Seconds; picture starts derived from ordering, cue timings independent. Existing limits 1000 blocks, 200 shots/cues, direct raster 1.3 MB/20 MP, JSON 12 MB, not future capacity commitments.

## Contracts
- Stable IDs survive rename/reorder/migrate; deleted targets unresolved, not silently reassigned. Validate candidate before commit; preserve raw invalid saves and distinguish dirty from persisted state.
- Deterministic, versioned migrations, legacy backup/reader, no unsupported schema overwrite. Verify new durable transaction before retiring old data. Explicit concurrent-tab conflicts.
- Immutable source artwork; framing, layers, annotations and derivatives separate. Validate direct and project imports including decode/bounds; cancel stale asynchronous operations.
- Shared explicit timebase and units; no implicit audio-to-picture timing changes. Define gaps, end, seek and cancellation. Quantization needs documented migration precision.
- Human-authored text never silently rewritten; reviewable suggestions and reversible commands.
- Local-first core; no third-party requests by default. Public preview is not private hosting. Render untrusted content as text; reject active HTML/SVG unless separately reviewed; bound allocations and revoke URLs.
- Incrementally separate model/commands, storage, asset adapter, rendering, timeline and export; no speculative rewrite. IndexedDB candidate only after testing.
- Typed graph introduced as needed: project/documents/scenes/blocks/beats/characters/locations/relations/shots/assets/sequence/tracks/cues/revisions/production/review. No disconnected authoritative copies.
- Asset provenance: ID, name, creator, source, rights/use, date, hash, dimensions/duration, derivative link and approval. INKLITH reuse requires file-level license/provenance/API tests. Raster exchange precedes layered formats.
