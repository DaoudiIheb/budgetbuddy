/**
 * @module state
 * Pure functions that read or change the BudgetBuddy state.
 * Functions that "change" the state return a NEW state object and never touch the DOM,
 * so they are easy to test. Amounts are integers in millimes, dates are "YYYY-MM-DD" strings.
 */

/* ------------------------------------------------------------------ */
/* Constants                                                           */
/* ------------------------------------------------------------------ */

/** The 8 built-in categories. They cannot be edited or deleted. */
export const BUILTIN_CATEGORIES = Object.freeze([
  { key: 'food', label: 'Food', emoji: '🍔', color: '#FF6B5B' },
  { key: 'transport', label: 'Transport', emoji: '🚌', color: '#1FB5A6' },
  { key: 'school', label: 'School', emoji: '📚', color: '#6C63FF' },
  { key: 'fun', label: 'Fun', emoji: '🎮', color: '#FFC145' },
  { key: 'clothes', label: 'Clothes', emoji: '👕', color: '#FF9F80' },
  { key: 'phone', label: 'Phone', emoji: '📱', color: '#4DA3FF' },
  { key: 'gifts', label: 'Gifts', emoji: '🎁', color: '#E26BD1' },
  { key: 'other', label: 'Other', emoji: '📦', color: '#8A90A8' },
]);

/** System category used only by "Add to savings". Never shown as a chip in the expense form. */
export const SAVINGS_CATEGORY = Object.freeze({ key: 'savings', label: 'Savings', emoji: '🐷', color: '#1D2349' });

/** Colours for custom categories, assigned in this order. */
export const EXTRA_PALETTE = Object.freeze(['#5BBF6A', '#A0522D', '#B39DDB', '#00838F', '#C2185B', '#F57C00']);

/** Avatars a profile can pick. */
export const AVATARS = Object.freeze(['🦊', '🐼', '🐯', '🐸', '🐙', '🦄', '🐨', '🦁']);

/** Emoji a custom category can pick. */
export const CATEGORY_EMOJIS = Object.freeze(['📖', '🎵', '⚽', '🎨', '💄', '🐶', '☕', '🍕', '🎬', '💊', '🚲', '🎧']);

/** Emoji a savings goal can pick (optional). */
export const GOAL_EMOJIS = Object.freeze(['🎧', '👟', '🎮', '📱', '🚲', '🎁', '✈️', '📚', '⚽', '🎸']);

/** Limits from the plan. */
export const LIMITS = Object.freeze({
  children: 5,
  customCategories: 6,
  activeGoals: 3,
  profileName: 20,
  goalName: 30,
  categoryName: 15,
  note: 60,
});

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */

/**
 * Deep copy of the state, so changes never touch the caller's object.
 * @param {object} state
 * @returns {object}
 */
function clone(state) {
  return structuredClone(state);
}

/**
 * Create a random id. Uses crypto.randomUUID() when available.
 * @returns {string}
 */
export function newId() {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const b = globalThis.crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/* ------------------------------------------------------------------ */
/* Dates (local time, "YYYY-MM-DD")                                    */
/* ------------------------------------------------------------------ */

/**
 * Format a Date as a local "YYYY-MM-DD" string.
 * @param {Date} date
 * @returns {string}
 */
export function toIsoDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Parse a "YYYY-MM-DD" string as a local Date at midnight.
 * @param {string} iso
 * @returns {Date}
 */
export function parseIsoDate(iso) {
  const [y, m, d] = String(iso).split('-').map(Number);
  return new Date(y, m - 1, d);
}

/**
 * True when the string is a real calendar date in "YYYY-MM-DD" form.
 * @param {string} iso
 * @returns {boolean}
 */
export function isValidIsoDate(iso) {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  return toIsoDate(parseIsoDate(iso)) === iso;
}

/**
 * Add a number of days to a date string.
 * @param {string} iso
 * @param {number} days
 * @returns {string}
 */
export function addDays(iso, days) {
  const d = parseIsoDate(iso);
  d.setDate(d.getDate() + days);
  return toIsoDate(d);
}

/**
 * Whole days from a to b (b - a).
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
export function daysBetween(a, b) {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000);
}

/**
 * Local calendar date of an ISO timestamp, or null if it is invalid.
 * @param {string} timestamp
 * @returns {string|null}
 */
export function localDateOf(timestamp) {
  const d = new Date(timestamp);
  return Number.isNaN(d.getTime()) ? null : toIsoDate(d);
}

/* ------------------------------------------------------------------ */
/* Creating a new state                                                */
/* ------------------------------------------------------------------ */

/**
 * Build a new profile object.
 * @param {{role: string, name: string, avatar: string, budget?: object|null, allowance?: object|null}} data
 * @param {string} nowIso
 * @returns {object}
 */
function makeProfile({ role, name, avatar, budget = null, allowance = null }, nowIso) {
  return {
    id: newId(),
    name: String(name).trim(),
    role,
    avatar,
    budget,
    allowance,
    customCategories: [],
    createdAt: nowIso,
  };
}

/**
 * Empty state shell.
 * @param {'student'|'family'} mode
 * @param {object[]} profiles
 * @returns {object}
 */
function baseState(mode, profiles) {
  return {
    schemaVersion: 1,
    mode,
    activeProfileId: profiles[0].id,
    profiles,
    expenses: [],
    goals: [],
    badges: [],
  };
}

/**
 * Create the state for a student (one profile with a monthly budget).
 * @param {{name: string, avatar: string, budgetAmount: number}} data
 * @param {string} nowIso
 * @returns {object}
 */
export function createStudentState({ name, avatar, budgetAmount }, nowIso) {
  const profile = makeProfile(
    { role: 'student', name, avatar, budget: { amount: budgetAmount, period: 'monthly', startDay: 1 } },
    nowIso,
  );
  return baseState('student', [profile]);
}

/**
 * Create the state for a family (one parent who manages 1 to 5 children).
 * @param {{parent: {name: string, avatar: string}, children: {name: string, avatar: string, allowanceAmount: number, period: string}[]}} data
 * @param {string} nowIso
 * @returns {object}
 */
export function createFamilyState({ parent, children }, nowIso) {
  if (!children.length) throw new Error('Please add at least one child.');
  if (children.length > LIMITS.children) throw new Error(`A family can have up to ${LIMITS.children} children.`);
  const parentProfile = makeProfile({ role: 'parent', name: parent.name, avatar: parent.avatar }, nowIso);
  const childProfiles = children.map((c) =>
    makeProfile(
      { role: 'child', name: c.name, avatar: c.avatar, allowance: { amount: c.allowanceAmount, period: c.period } },
      nowIso,
    ),
  );
  return baseState('family', [parentProfile, ...childProfiles]);
}

/* ------------------------------------------------------------------ */
/* Profiles                                                            */
/* ------------------------------------------------------------------ */

/**
 * Find a profile by id.
 * @param {object} state
 * @param {string} id
 * @returns {object|undefined}
 */
export function getProfile(state, id) {
  return state.profiles.find((p) => p.id === id);
}

/**
 * The active profile (falls back to the first profile).
 * @param {object} state
 * @returns {object}
 */
export function getActiveProfile(state) {
  return getProfile(state, state.activeProfileId) || state.profiles[0];
}

/**
 * All child profiles, in the order they were added.
 * @param {object} state
 * @returns {object[]}
 */
export function getChildren(state) {
  return state.profiles.filter((p) => p.role === 'child');
}

/**
 * Make another profile the active one.
 * @param {object} state
 * @param {string} id
 * @returns {object}
 */
export function setActiveProfile(state, id) {
  if (!getProfile(state, id)) return state;
  return { ...state, activeProfileId: id };
}

/**
 * Check a profile name. Returns an error message or null.
 * @param {string} name
 * @returns {string|null}
 */
export function validateProfileName(name) {
  const n = String(name ?? '').trim();
  if (!n) return 'Please enter a name.';
  if (n.length > LIMITS.profileName) return `Please use ${LIMITS.profileName} characters or fewer.`;
  return null;
}

/**
 * Add a child to a family.
 * @param {object} state
 * @param {{name: string, avatar: string, allowance: {amount: number, period: string}}} data
 * @param {string} nowIso
 * @returns {{state: object, profile: object}}
 */
export function addChild(state, { name, avatar, allowance }, nowIso) {
  if (state.mode !== 'family') throw new Error('Children can only be added in family mode.');
  if (getChildren(state).length >= LIMITS.children) {
    throw new Error(`A family can have up to ${LIMITS.children} children.`);
  }
  const next = clone(state);
  const profile = makeProfile({ role: 'child', name, avatar, allowance: { ...allowance } }, nowIso);
  next.profiles.push(profile);
  return { state: next, profile };
}

/**
 * Change a profile's name, avatar, budget or allowance. A new budget applies to the current period at once.
 * @param {object} state
 * @param {string} id
 * @param {{name?: string, avatar?: string, budget?: object, allowance?: object}} changes
 * @returns {object}
 */
export function updateProfile(state, id, changes) {
  const next = clone(state);
  const p = getProfile(next, id);
  if (!p) throw new Error('This profile no longer exists.');
  if (changes.name !== undefined) p.name = String(changes.name).trim();
  if (changes.avatar !== undefined) p.avatar = changes.avatar;
  if (changes.budget !== undefined && p.role === 'student') p.budget = { ...p.budget, ...changes.budget };
  if (changes.allowance !== undefined && p.role === 'child') p.allowance = { ...p.allowance, ...changes.allowance };
  return next;
}

/**
 * Remove a child and everything that belongs to them (expenses, goals, badges).
 * @param {object} state
 * @param {string} id
 * @returns {object}
 */
export function removeChild(state, id) {
  const child = getProfile(state, id);
  if (!child || child.role !== 'child') return state;
  if (getChildren(state).length <= 1) throw new Error('A family needs at least one child.');
  const next = clone(state);
  next.profiles = next.profiles.filter((p) => p.id !== id);
  next.expenses = next.expenses.filter((e) => e.profileId !== id);
  next.goals = next.goals.filter((g) => g.profileId !== id);
  next.badges = next.badges.filter((b) => b.profileId !== id);
  if (next.activeProfileId === id) next.activeProfileId = next.profiles[0].id;
  return next;
}

/**
 * The date a profile was created (local), used to know which periods were "full".
 * @param {object} profile
 * @returns {string}
 */
export function profileCreatedDate(profile) {
  return localDateOf(profile.createdAt) || '1970-01-01';
}

/* ------------------------------------------------------------------ */
/* Budget periods                                                      */
/* ------------------------------------------------------------------ */

/**
 * Budget settings for a profile: student = monthly budget, child = allowance. Parent = null.
 * @param {object} profile
 * @returns {{amount: number, period: 'weekly'|'monthly', startDay: number}|null}
 */
export function getBudgetConfig(profile) {
  if (!profile) return null;
  if (profile.role === 'child' && profile.allowance) {
    return { amount: profile.allowance.amount, period: profile.allowance.period === 'monthly' ? 'monthly' : 'weekly', startDay: 1 };
  }
  if (profile.role === 'student' && profile.budget) {
    const startDay = Math.min(28, Math.max(1, Number(profile.budget.startDay) || 1));
    return { amount: profile.budget.amount, period: profile.budget.period === 'weekly' ? 'weekly' : 'monthly', startDay };
  }
  return null;
}

/**
 * The budget period that contains `today`, or an earlier one with a negative offset.
 * Weeks start on Monday. Months start on `startDay` (1..28).
 * @param {{period: string, startDay: number}} config
 * @param {string} today "YYYY-MM-DD"
 * @param {number} [offset=0] 0 = current period, -1 = previous period...
 * @returns {{start: string, end: string, kind: 'weekly'|'monthly'}}
 */
export function getPeriod(config, today, offset = 0) {
  const t = parseIsoDate(today);
  if (config.period === 'weekly') {
    const dayOfWeek = (t.getDay() + 6) % 7; // Monday = 0
    const start = addDays(today, -dayOfWeek + 7 * offset);
    return { start, end: addDays(start, 6), kind: 'weekly' };
  }
  const startDay = config.startDay || 1;
  let month = t.getMonth();
  if (t.getDate() < startDay) month -= 1;
  month += offset;
  const start = new Date(t.getFullYear(), month, startDay);
  const end = new Date(t.getFullYear(), month + 1, startDay);
  end.setDate(end.getDate() - 1);
  return { start: toIsoDate(start), end: toIsoDate(end), kind: 'monthly' };
}

/**
 * Every date of a period, in order.
 * @param {{start: string, end: string}} period
 * @returns {string[]}
 */
export function periodDays(period) {
  const days = [];
  for (let d = period.start; d <= period.end; d = addDays(d, 1)) days.push(d);
  return days;
}

/**
 * Colour level of the progress bar: ok (< 75 %), warn (75 % to 100 %), over (> 100 %).
 * @param {number} spent
 * @param {number} budget
 * @returns {'ok'|'warn'|'over'}
 */
export function spendingLevel(spent, budget) {
  if (spent * 100 < budget * 75) return 'ok';
  if (spent <= budget) return 'warn';
  return 'over';
}

/**
 * Totals for one profile and one period. Savings count as spent.
 * @param {object} state
 * @param {object} profile
 * @param {{start: string, end: string}} period
 * @returns {{budget: number, spent: number, savings: number, left: number, level: string, byCategory: Map<string, number>, expenses: object[]}}
 */
export function summarizePeriod(state, profile, period) {
  const config = getBudgetConfig(profile);
  const expenses = state.expenses.filter(
    (e) => e.profileId === profile.id && e.date >= period.start && e.date <= period.end,
  );
  let spent = 0;
  let savings = 0;
  const byCategory = new Map();
  for (const e of expenses) {
    spent += e.amount;
    if (e.category === SAVINGS_CATEGORY.key) savings += e.amount;
    byCategory.set(e.category, (byCategory.get(e.category) || 0) + e.amount);
  }
  const budget = config ? config.amount : 0;
  return { budget, spent, savings, left: budget - spent, level: spendingLevel(spent, budget), byCategory, expenses };
}

/* ------------------------------------------------------------------ */
/* Categories                                                          */
/* ------------------------------------------------------------------ */

/**
 * Display info for a custom category.
 * @param {{id: string, name: string, emoji: string, color: string}} c
 * @returns {{key: string, label: string, emoji: string, color: string, custom: true}}
 */
function customToInfo(c) {
  return { key: c.id, label: c.name, emoji: c.emoji, color: c.color, custom: true };
}

/**
 * Categories a profile can choose for an expense: the 8 built-ins, then its custom ones.
 * @param {object} profile
 * @returns {{key: string, label: string, emoji: string, color: string, custom?: boolean}[]}
 */
export function listCategories(profile) {
  return [...BUILTIN_CATEGORIES, ...((profile && profile.customCategories) || []).map(customToInfo)];
}

/**
 * Display info for any category key (built-in, savings or custom). Unknown keys show as "Other".
 * @param {object} profile
 * @param {string} key
 * @returns {{key: string, label: string, emoji: string, color: string}}
 */
export function getCategoryInfo(profile, key) {
  if (key === SAVINGS_CATEGORY.key) return SAVINGS_CATEGORY;
  const builtin = BUILTIN_CATEGORIES.find((c) => c.key === key);
  if (builtin) return builtin;
  const custom = ((profile && profile.customCategories) || []).find((c) => c.id === key);
  if (custom) return customToInfo(custom);
  return BUILTIN_CATEGORIES[BUILTIN_CATEGORIES.length - 1];
}

/**
 * True when the key is a category the user may choose (not savings).
 * @param {object} profile
 * @param {string} key
 * @returns {boolean}
 */
export function isSelectableCategory(profile, key) {
  return listCategories(profile).some((c) => c.key === key);
}

/**
 * Check a custom category name. Returns an error message or null.
 * @param {object} profile
 * @param {string} name
 * @param {string|null} [excludeId] Id of the category being renamed.
 * @returns {string|null}
 */
export function validateCategoryName(profile, name, excludeId = null) {
  const n = String(name ?? '').trim();
  if (!n) return 'Please enter a name.';
  if (n.length > LIMITS.categoryName) return `Please use ${LIMITS.categoryName} characters or fewer.`;
  const lower = n.toLowerCase();
  const taken =
    [...BUILTIN_CATEGORIES, SAVINGS_CATEGORY].some((c) => c.label.toLowerCase() === lower) ||
    (profile.customCategories || []).some((c) => c.id !== excludeId && c.name.toLowerCase() === lower);
  return taken ? 'You already have a category with this name.' : null;
}

/**
 * Add a custom category to a profile. Its colour is the first unused colour of EXTRA_PALETTE.
 * @param {object} state
 * @param {string} profileId
 * @param {{name: string, emoji: string}} data
 * @returns {{state: object, category: object}}
 */
export function addCustomCategory(state, profileId, { name, emoji }) {
  const next = clone(state);
  const p = getProfile(next, profileId);
  if (!p || p.role === 'parent') throw new Error('This profile cannot have categories.');
  p.customCategories = p.customCategories || [];
  if (p.customCategories.length >= LIMITS.customCategories) {
    throw new Error(`You can have up to ${LIMITS.customCategories} custom categories.`);
  }
  const error = validateCategoryName(p, name);
  if (error) throw new Error(error);
  const used = new Set(p.customCategories.map((c) => c.color));
  const color = EXTRA_PALETTE.find((c) => !used.has(c)) || EXTRA_PALETTE[0];
  const category = { id: newId(), name: String(name).trim(), emoji: emoji || CATEGORY_EMOJIS[0], color };
  p.customCategories.push(category);
  return { state: next, category };
}

/**
 * Rename a custom category or change its emoji.
 * @param {object} state
 * @param {string} profileId
 * @param {string} categoryId
 * @param {{name: string, emoji: string}} data
 * @returns {object}
 */
export function updateCustomCategory(state, profileId, categoryId, { name, emoji }) {
  const next = clone(state);
  const p = getProfile(next, profileId);
  const c = p && (p.customCategories || []).find((x) => x.id === categoryId);
  if (!c) throw new Error('This category no longer exists.');
  const error = validateCategoryName(p, name, categoryId);
  if (error) throw new Error(error);
  c.name = String(name).trim();
  if (emoji) c.emoji = emoji;
  return next;
}

/**
 * Delete a custom category. Its expenses move to "other".
 * @param {object} state
 * @param {string} profileId
 * @param {string} categoryId
 * @returns {object}
 */
export function deleteCustomCategory(state, profileId, categoryId) {
  const next = clone(state);
  const p = getProfile(next, profileId);
  if (!p) return state;
  p.customCategories = (p.customCategories || []).filter((c) => c.id !== categoryId);
  for (const e of next.expenses) {
    if (e.profileId === profileId && e.category === categoryId) e.category = 'other';
  }
  return next;
}

/**
 * Number of expenses of a profile in a category.
 * @param {object} state
 * @param {string} profileId
 * @param {string} key
 * @returns {number}
 */
export function countExpensesInCategory(state, profileId, key) {
  return state.expenses.filter((e) => e.profileId === profileId && e.category === key).length;
}

/* ------------------------------------------------------------------ */
/* Expenses                                                            */
/* ------------------------------------------------------------------ */

/**
 * Throw if an expense amount is not a positive integer of millimes.
 * @param {number} amount
 */
function assertAmount(amount) {
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error('The amount must be more than 0.');
}

/**
 * Add an expense.
 * @param {object} state
 * @param {{profileId: string, amount: number, category: string, note?: string, date: string}} data
 * @param {string} nowIso
 * @returns {{state: object, expense: object}}
 */
export function addExpense(state, { profileId, amount, category, note = '', date }, nowIso) {
  assertAmount(amount);
  const profile = getProfile(state, profileId);
  if (!profile || profile.role === 'parent') throw new Error('Expenses can only be added to a student or child profile.');
  if (!isSelectableCategory(profile, category)) throw new Error('Please choose a category.');
  const next = clone(state);
  const expense = {
    id: newId(),
    profileId,
    amount,
    category,
    note: String(note).trim().slice(0, LIMITS.note),
    date,
    createdAt: nowIso,
  };
  next.expenses.push(expense);
  return { state: next, expense };
}

/**
 * Change an expense. Savings entries cannot be changed.
 * @param {object} state
 * @param {string} id
 * @param {{amount: number, category: string, note: string, date: string}} changes
 * @returns {object}
 */
export function updateExpense(state, id, { amount, category, note, date }) {
  assertAmount(amount);
  const next = clone(state);
  const e = next.expenses.find((x) => x.id === id);
  if (!e) throw new Error('This expense no longer exists.');
  if (e.category === SAVINGS_CATEGORY.key) throw new Error("Savings can't be edited.");
  const profile = getProfile(next, e.profileId);
  if (!isSelectableCategory(profile, category)) throw new Error('Please choose a category.');
  Object.assign(e, { amount, category, note: String(note ?? '').trim().slice(0, LIMITS.note), date });
  return next;
}

/**
 * Delete an expense. Savings entries cannot be deleted.
 * @param {object} state
 * @param {string} id
 * @returns {object}
 */
export function deleteExpense(state, id) {
  const e = state.expenses.find((x) => x.id === id);
  if (!e) return state;
  if (e.category === SAVINGS_CATEGORY.key) throw new Error("Savings can't be deleted.");
  return { ...state, expenses: state.expenses.filter((x) => x.id !== id) };
}

/* ------------------------------------------------------------------ */
/* Savings goals                                                       */
/* ------------------------------------------------------------------ */

/**
 * Active (not completed) goals of a profile, oldest first.
 * @param {object} state
 * @param {string} profileId
 * @returns {object[]}
 */
export function activeGoals(state, profileId) {
  return state.goals.filter((g) => g.profileId === profileId && !g.completedAt);
}

/**
 * Completed goals of a profile, most recent first.
 * @param {object} state
 * @param {string} profileId
 * @returns {object[]}
 */
export function completedGoals(state, profileId) {
  return state.goals
    .filter((g) => g.profileId === profileId && g.completedAt)
    .sort((a, b) => String(b.completedAt).localeCompare(String(a.completedAt)));
}

/**
 * Progress of a goal: whole percent (0..100) and millimes still to save.
 * @param {{saved: number, target: number}} goal
 * @returns {{pct: number, toGo: number}}
 */
export function goalProgress(goal) {
  const pct = goal.target > 0 ? Math.min(100, Math.floor((goal.saved * 100) / goal.target)) : 0;
  return { pct, toGo: Math.max(0, goal.target - goal.saved) };
}

/**
 * Check a goal name. Returns an error message or null.
 * @param {string} name
 * @returns {string|null}
 */
export function validateGoalName(name) {
  const n = String(name ?? '').trim();
  if (!n) return 'Please give your goal a name.';
  if (n.length > LIMITS.goalName) return `Please use ${LIMITS.goalName} characters or fewer.`;
  return null;
}

/**
 * Create a savings goal (at most 3 active goals per profile).
 * @param {object} state
 * @param {{profileId: string, name: string, target: number, emoji?: string}} data
 * @param {string} nowIso
 * @returns {{state: object, goal: object}}
 */
export function addGoal(state, { profileId, name, target, emoji = '' }, nowIso) {
  assertAmount(target);
  if (activeGoals(state, profileId).length >= LIMITS.activeGoals) {
    throw new Error(`You can have up to ${LIMITS.activeGoals} active goals.`);
  }
  const next = clone(state);
  const goal = { id: newId(), profileId, name: String(name).trim(), emoji, target, saved: 0, createdAt: nowIso, completedAt: null };
  next.goals.push(goal);
  return { state: next, goal };
}

/**
 * Edit a goal. If the new target is not more than the amount saved, the goal is completed.
 * @param {object} state
 * @param {string} id
 * @param {{name: string, target: number, emoji: string}} changes
 * @param {string} nowIso
 * @returns {{state: object, completed: boolean}}
 */
export function updateGoal(state, id, { name, target, emoji }, nowIso) {
  assertAmount(target);
  const next = clone(state);
  const g = next.goals.find((x) => x.id === id);
  if (!g) throw new Error('This goal no longer exists.');
  Object.assign(g, { name: String(name).trim(), target, emoji: emoji || '' });
  let completed = false;
  if (!g.completedAt && g.saved >= g.target) {
    g.completedAt = nowIso;
    completed = true;
  }
  return { state: next, completed };
}

/**
 * Delete a goal. Its savings expenses stay in the history and still count as spent.
 * @param {object} state
 * @param {string} id
 * @returns {object}
 */
export function deleteGoal(state, id) {
  return { ...state, goals: state.goals.filter((g) => g.id !== id) };
}

/**
 * Put money into a goal. This records a "savings" expense (it counts as spent in the budget).
 * The amount cannot be more than what is still needed.
 * @param {object} state
 * @param {{goalId: string, amount: number, date: string}} data
 * @param {string} nowIso
 * @returns {{state: object, completed: boolean, expense: object}}
 */
export function saveToGoal(state, { goalId, amount, date }, nowIso) {
  assertAmount(amount);
  const next = clone(state);
  const g = next.goals.find((x) => x.id === goalId);
  if (!g) throw new Error('This goal no longer exists.');
  if (g.completedAt) throw new Error('This goal is already complete.');
  const { toGo } = goalProgress(g);
  if (amount > toGo) throw new Error('That is more than you need for this goal.');
  const expense = {
    id: newId(),
    profileId: g.profileId,
    amount,
    category: SAVINGS_CATEGORY.key,
    goalId: g.id,
    note: '',
    date,
    createdAt: nowIso,
  };
  next.expenses.push(expense);
  g.saved += amount;
  let completed = false;
  if (g.saved >= g.target) {
    g.completedAt = nowIso;
    completed = true;
  }
  return { state: next, completed, expense };
}
