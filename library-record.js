import {valid} from './model.js';

// MON-05A: pure record/transaction decisions. No database or legacy key is
// opened or changed by this module. A future readwrite transaction must read
// the current record and apply the returned write before releasing its lock.
export const RECORD_VERSION = 1;
export const LEGACY_ID = 'legacy-v1';
export const MAX_PROJECT_BYTES = 12000000;
const validId = id => typeof id === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(id);
const validRevision = n => Number.isSafeInteger(n) && n >= 1;
const result = status => ({status});

export function inspectProjectRaw(raw) {
  if (typeof raw !== 'string') return result('invalid');
  if (raw.length > MAX_PROJECT_BYTES) return result('too-large');
  const bytes = new TextEncoder().encode(raw);
  if (bytes.length > MAX_PROJECT_BYTES) return result('too-large');
  // A portable UTF-8 backup must preserve even the source string exactly.
  if (new TextDecoder('utf-8', {fatal:true, ignoreBOM:true}).decode(bytes) !== raw) return result('nonportable');
  try {
    const project = JSON.parse(raw);
    if (!valid(project)) return result('invalid');
    return {status:'ready', project};
  } catch { return result('invalid'); }
}

export function inspectRecord(record) {
  if (!record || record.recordVersion !== RECORD_VERSION || !validId(record.id) || !validRevision(record.revision)) return result('invalid-record');
  const parsed = inspectProjectRaw(record.raw);
  if (parsed.status !== 'ready') return result('invalid-record');
  return {status:'ready', id:record.id, revision:record.revision, project:parsed.project};
}

function write(id, revision, raw) {
  return {status:'write', record:{recordVersion:RECORD_VERSION, id, revision, raw}};
}

// Only undefined means absent (IndexedDB get on a missing key). Corrupt,
// unsupported or wrong-key records are never treated as an empty slot.
export function planLibraryWrite(current, operation) {
  if (!operation || !['create','copy-legacy','save'].includes(operation.kind) || !validId(operation.id)) return result('invalid-operation');
  const {kind,id,raw,expectedRevision} = operation;
  if ((kind === 'copy-legacy' && id !== LEGACY_ID) || (kind === 'create' && id === LEGACY_ID)) return result('invalid-operation');
  if (kind === 'save' && !validRevision(expectedRevision)) return result('invalid-operation');
  if (current !== undefined) {
    if (inspectRecord(current).status !== 'ready' || current.id !== id) return result('invalid-record');
  }
  if (kind === 'save') {
    if (current === undefined || current.revision !== expectedRevision) return result('conflict');
  } else if (current !== undefined) {
    if (kind === 'copy-legacy' && current.raw === raw) return {status:'unchanged', revision:current.revision};
    return result('conflict');
  }
  const checked = inspectProjectRaw(raw);
  if (checked.status !== 'ready') return result(checked.status);
  if (kind !== 'save') return write(id,1,raw);
  if (raw === current.raw) return {status:'unchanged', revision:current.revision};
  if (current.revision === Number.MAX_SAFE_INTEGER) return result('revision-exhausted');
  return write(id,current.revision+1,raw);
}
