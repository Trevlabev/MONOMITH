import {sample, valid} from './model.js';

export const PROJECT_KEY = 'monomith.prototype.v1';

// A session may write only after it has observed the previous stored value.
// This is an optimistic guard, not an atomic multi-tab transaction.
export function openProjectStorage(getStorage) {
  let store, expected = null, lock = null, recoveryRaw = null;
  let project = sample(), state = 'draft';
  try {
    store = getStorage();
    expected = store.getItem(PROJECT_KEY);
  } catch {
    lock = state = 'unavailable';
  }
  if (!lock && expected !== null) {
    try {
      const candidate = JSON.parse(expected);
      if (!valid(candidate)) throw Error('Invalid project');
      project = candidate;
      state = 'saved';
    } catch {
      recoveryRaw = expected;
      lock = state = 'recovery';
    }
  }
  function save(candidate) {
    if (lock) return lock;
    try {
      if (!valid(candidate)) return 'invalid';
      const raw = JSON.stringify(candidate);
      if (store.getItem(PROJECT_KEY) !== expected) {
        lock = 'conflict';
        return lock;
      }
      if (raw !== expected) store.setItem(PROJECT_KEY, raw);
      expected = raw;
      return 'saved';
    } catch {
      return 'write-failed';
    }
  }
  return {project, state, recoveryRaw, save};
}
