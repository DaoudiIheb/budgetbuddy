/**
 * @module storage
 * Load and save the whole app state in localStorage under one key.
 * Bad or missing data never crashes the app: it is reported so the app can start onboarding.
 */

/** The only localStorage key BudgetBuddy uses. */
export const STORAGE_KEY = 'budgetbuddy.v1';

/** Current schema version. */
export const SCHEMA_VERSION = 1;

const ROLES = new Set(['student', 'parent', 'child']);
const PERIODS = new Set(['weekly', 'monthly']);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * @param {unknown} v
 * @returns {boolean}
 */
const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * @param {unknown} v
 * @returns {boolean}
 */
const isPositiveInt = (v) => Number.isSafeInteger(v) && v > 0;

/**
 * @param {unknown} v
 * @returns {boolean}
 */
const isText = (v) => typeof v === 'string' && v.length > 0;

/**
 * True when localStorage can be written.
 * @returns {boolean}
 */
export function isStorageAvailable() {
  try {
    const key = '__budgetbuddy_test__';
    localStorage.setItem(key, '1');
    localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

/**
 * Read the saved state.
 * @returns {{state: object|null, status: 'ok'|'empty'|'corrupt'|'unavailable'}}
 */
export function loadState() {
  let raw;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    return { state: null, status: 'unavailable' };
  }
  if (raw === null) return { state: null, status: 'empty' };
  try {
    const state = sanitizeState(JSON.parse(raw));
    return state ? { state, status: 'ok' } : { state: null, status: 'corrupt' };
  } catch {
    return { state: null, status: 'corrupt' };
  }
}

/**
 * Save the whole state.
 * @param {object} state
 * @returns {boolean} false when the browser refused (storage full or blocked).
 */
export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/**
 * Delete all saved data.
 * @returns {boolean}
 */
export function clearState() {
  try {
    localStorage.removeItem(STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

/**
 * @param {unknown} p
 * @returns {boolean}
 */
function isValidProfile(p) {
  if (!isObject(p) || !isText(p.id) || typeof p.name !== 'string' || !ROLES.has(p.role)) return false;
  if (p.role === 'student') return isObject(p.budget) && isPositiveInt(p.budget.amount);
  if (p.role === 'child') return isObject(p.allowance) && isPositiveInt(p.allowance.amount) && PERIODS.has(p.allowance.period);
  return true;
}

/**
 * @param {unknown} c
 * @returns {boolean}
 */
function isValidCategory(c) {
  return isObject(c) && isText(c.id) && isText(c.name) && typeof c.emoji === 'string' && typeof c.color === 'string';
}

/**
 * @param {unknown} e
 * @returns {boolean}
 */
function isValidExpense(e) {
  return (
    isObject(e) &&
    isText(e.id) &&
    isText(e.profileId) &&
    isPositiveInt(e.amount) &&
    isText(e.category) &&
    typeof e.date === 'string' &&
    DATE_RE.test(e.date)
  );
}

/**
 * @param {unknown} g
 * @returns {boolean}
 */
function isValidGoal(g) {
  return (
    isObject(g) &&
    isText(g.id) &&
    isText(g.profileId) &&
    typeof g.name === 'string' &&
    isPositiveInt(g.target) &&
    Number.isSafeInteger(g.saved) &&
    g.saved >= 0
  );
}

/**
 * Check parsed JSON and return a clean state, or null if it cannot be used.
 * Broken items inside the lists are dropped; a broken top level returns null.
 * @param {unknown} data
 * @returns {object|null}
 */
export function sanitizeState(data) {
  if (!isObject(data) || data.schemaVersion !== SCHEMA_VERSION) return null;
  if (data.mode !== 'student' && data.mode !== 'family') return null;
  if (!Array.isArray(data.profiles)) return null;

  const profiles = data.profiles.filter(isValidProfile).map((p) => ({
    ...p,
    avatar: typeof p.avatar === 'string' && p.avatar ? p.avatar : '🙂',
    customCategories: Array.isArray(p.customCategories) ? p.customCategories.filter(isValidCategory) : [],
    createdAt: typeof p.createdAt === 'string' ? p.createdAt : new Date(0).toISOString(),
  }));
  if (data.mode === 'student' && !profiles.some((p) => p.role === 'student')) return null;
  if (data.mode === 'family' && (!profiles.some((p) => p.role === 'parent') || !profiles.some((p) => p.role === 'child'))) {
    return null;
  }

  const ids = new Set(profiles.map((p) => p.id));
  const list = (v) => (Array.isArray(v) ? v : []);
  const expenses = list(data.expenses)
    .filter((e) => isValidExpense(e) && ids.has(e.profileId))
    .map((e) => ({ ...e, note: typeof e.note === 'string' ? e.note : '' }));
  const goals = list(data.goals)
    .filter((g) => isValidGoal(g) && ids.has(g.profileId))
    .map((g) => ({ ...g, emoji: typeof g.emoji === 'string' ? g.emoji : '', completedAt: g.completedAt || null }));
  const badges = list(data.badges).filter((b) => isObject(b) && ids.has(b.profileId) && isText(b.badgeId));

  return {
    schemaVersion: SCHEMA_VERSION,
    mode: data.mode,
    activeProfileId: ids.has(data.activeProfileId) ? data.activeProfileId : profiles[0].id,
    profiles,
    expenses,
    goals,
    badges,
  };
}
