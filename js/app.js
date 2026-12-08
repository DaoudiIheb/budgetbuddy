/**
 * @module app
 * Entry point: loads the state, routes between screens (hash routing) and wires every user action.
 */

import { formatTND, parseAmount } from './money.js';
import { clearState, isStorageAvailable, loadState, saveState } from './storage.js';
import {
  AVATARS,
  CATEGORY_EMOJIS,
  LIMITS,
  addChild,
  addCustomCategory,
  addExpense,
  addGoal,
  countExpensesInCategory,
  createFamilyState,
  createStudentState,
  deleteCustomCategory,
  deleteExpense,
  deleteGoal,
  getActiveProfile,
  getBudgetConfig,
  getChildren,
  getPeriod,
  getProfile,
  goalProgress,
  isSelectableCategory,
  isValidIsoDate,
  removeChild,
  saveToGoal,
  setActiveProfile,
  summarizePeriod,
  toIsoDate,
  updateCustomCategory,
  updateExpense,
  updateGoal,
  updateProfile,
  validateCategoryName,
  validateGoalName,
  validateProfileName,
} from './state.js';
import { checkBadges } from './badges.js';
import {
  buildCategorySlices,
  buildDailySeries,
  chartsAvailable,
  destroyAllCharts,
  drawDoughnut,
  drawLine,
} from './charts.js';
import {
  closeSheet,
  confirmDialog,
  launchConfetti,
  openSheet,
  renderBadges,
  renderCategoryChips,
  renderCategoryForm,
  renderCharts,
  renderChildForm,
  renderDebugBar,
  renderExpenseForm,
  renderFamily,
  renderGoalForm,
  renderGoals,
  renderHeader,
  renderHistory,
  renderHome,
  renderNav,
  renderOnboarding,
  renderSaveForm,
  renderSettings,
  showFieldErrors,
  showToast,
} from './ui.js';

/* ------------------------------------------------------------------ */
/* App namespace (the only global)                                     */
/* ------------------------------------------------------------------ */

const DEBUG = new URLSearchParams(window.location.search).get('debug') === '1';
const DEBUG_KEY = 'budgetbuddy.debugToday';
const SCREENS = ['onboarding', 'home', 'history', 'charts', 'goals', 'badges', 'family', 'settings'];
const TITLES = {
  onboarding: 'Welcome',
  home: 'Home',
  history: 'History',
  charts: 'Charts',
  goals: 'Goals',
  badges: 'Badges',
  family: 'Family',
  settings: 'Settings',
};

/** Everything the running app keeps in memory. */
const app = {
  /** @type {object|null} */
  state: null,
  /** Onboarding answers so far. */
  draft: freshDraft(),
  /** Message shown on the first onboarding step. */
  notice: '',
  history: { filter: 'all', sort: 'date-desc' },
  chartOffset: 0,
  /** @type {string|null} */
  lastRoute: null,
};

window.BudgetBuddy = app;

/**
 * Empty onboarding draft.
 * @returns {{step: number, mode: string|null, profile: {name: string, avatar: string}, budget: number|null, children: object[]}}
 */
function freshDraft() {
  return { step: 1, mode: null, profile: { name: '', avatar: AVATARS[0] }, budget: null, children: [] };
}

/* ------------------------------------------------------------------ */
/* Dates (with the ?debug=1 fake "today")                               */
/* ------------------------------------------------------------------ */

/**
 * The fake date set in debug mode, or null.
 * @returns {string|null}
 */
function fakeToday() {
  if (!DEBUG) return null;
  try {
    const value = sessionStorage.getItem(DEBUG_KEY);
    return value && isValidIsoDate(value) ? value : null;
  } catch {
    return null;
  }
}

/**
 * Today's date as "YYYY-MM-DD" (the fake one in debug mode).
 * @returns {string}
 */
function today() {
  return fakeToday() || toIsoDate(new Date());
}

/**
 * Current timestamp. In debug mode, the fake date with the real time of day.
 * @returns {string}
 */
function nowIso() {
  const real = new Date();
  const fake = fakeToday();
  if (!fake) return real.toISOString();
  const [y, m, d] = fake.split('-').map(Number);
  return new Date(y, m - 1, d, real.getHours(), real.getMinutes(), real.getSeconds()).toISOString();
}

/* ------------------------------------------------------------------ */
/* State changes                                                       */
/* ------------------------------------------------------------------ */

/**
 * Show or hide the storage error banner.
 * @param {boolean} show
 */
function setStorageBanner(show) {
  const banner = document.getElementById('banner');
  banner.hidden = !show;
  banner.textContent = show
    ? "We can't save your data in this browser right now (storage may be full or blocked, for example in private mode). Your changes will be lost when you close this page."
    : '';
}

/** Save the state to localStorage and report problems. */
function persist() {
  if (!app.state) return;
  setStorageBanner(!saveState(app.state));
}

/**
 * Toast for each new badge.
 * @param {{profileId: string, profileName: string, badge: object}[]} earned
 */
function announceBadges(earned) {
  const activeId = app.state ? app.state.activeProfileId : null;
  for (const e of earned) {
    const who = e.profileId === activeId ? 'You earned' : `${e.profileName} earned`;
    showToast(`${e.badge.emoji} ${who} a badge: ${e.badge.name}!`, 'badge', 5000);
  }
}

/**
 * Replace the state, check badges, save, re-render and announce new badges.
 * @param {object} next
 */
function commit(next) {
  const result = checkBadges(next, today(), nowIso());
  app.state = result.state;
  persist();
  render();
  announceBadges(result.earned);
}

/**
 * Show a warning if the active profile is now over budget for the current period.
 * @param {object} profile
 * @param {string} date Date of the expense that was just saved.
 */
function warnIfOverBudget(profile, date) {
  const config = getBudgetConfig(profile);
  if (!config) return;
  const period = getPeriod(config, today());
  if (date < period.start || date > period.end) return;
  const s = summarizePeriod(app.state, getProfile(app.state, profile.id), period);
  if (s.left < 0) showToast(`You are now ${formatTND(-s.left)} over your budget.`, 'warning', 6000);
}

/* ------------------------------------------------------------------ */
/* Routing and rendering                                               */
/* ------------------------------------------------------------------ */

/**
 * Route asked for in the URL hash, e.g. "#/history" -> "history".
 * @returns {string}
 */
function hashRoute() {
  return window.location.hash.replace(/^#\/?/, '').split(/[?/]/)[0];
}

/**
 * The route to show: the one in the hash if it is allowed for the active profile, otherwise its home.
 * @returns {string}
 */
function resolveRoute() {
  if (!app.state) return 'onboarding';
  const wanted = hashRoute();
  const profile = getActiveProfile(app.state);
  const allowed = profile.role === 'parent'
    ? ['family', 'settings']
    : ['home', 'history', 'charts', 'goals', 'badges', 'settings'];
  if (allowed.includes(wanted)) return wanted;
  return profile.role === 'parent' ? 'family' : 'home';
}

/** Draw the whole page for the current route. */
function render() {
  const route = resolveRoute();
  if (hashRoute() !== route) {
    // Fix the URL; the hashchange event renders again.
    window.location.replace(`#/${route}`);
    return;
  }
  destroyAllCharts();

  const header = document.getElementById('app-header');
  const nav = document.getElementById('app-nav');
  header.innerHTML = renderHeader(app.state);
  nav.hidden = !app.state;
  document.querySelector('.app').classList.toggle('no-nav', !app.state);
  nav.innerHTML = app.state ? renderNav(app.state, route) : '';

  const ctx = {
    state: app.state,
    today: today(),
    chartsReady: chartsAvailable(),
    view: app.history,
    offset: app.chartOffset,
  };
  const renderers = {
    onboarding: () => renderOnboarding(app.draft, app.notice),
    home: () => renderHome(ctx),
    history: () => renderHistory(ctx),
    charts: () => renderCharts(ctx),
    goals: () => renderGoals(ctx),
    badges: () => renderBadges(ctx),
    family: () => renderFamily(ctx),
    settings: () => renderSettings(ctx),
  };
  for (const name of SCREENS) {
    const section = document.getElementById(`screen-${name}`);
    if (name === route) {
      section.innerHTML = renderers[name]();
      section.hidden = false;
    } else if (!section.hidden || section.innerHTML) {
      section.hidden = true;
      section.innerHTML = '';
    }
  }
  drawCharts(route);
  renderDebug();

  document.title = `${TITLES[route]} · BudgetBuddy`;
  if (route !== app.lastRoute) {
    const isFirstRender = app.lastRoute === null;
    app.lastRoute = route;
    window.scrollTo(0, 0);
    if (!isFirstRender) focusScreenTitle();
  }
}

/** Move keyboard focus to the screen heading (after navigation). */
function focusScreenTitle() {
  const title = document.querySelector('.screen:not([hidden]) .screen-title');
  if (title) title.focus({ preventScroll: true });
}

/**
 * Fill the chart canvases of the current screen.
 * @param {string} route
 */
function drawCharts(route) {
  if (!app.state || !chartsAvailable()) return;
  const profile = getActiveProfile(app.state);
  const config = getBudgetConfig(profile);
  if (!config) return;
  if (route === 'home') {
    const s = summarizePeriod(app.state, profile, getPeriod(config, today()));
    drawDoughnut(document.getElementById('chart-mini'), buildCategorySlices(s, profile), { compact: true });
  } else if (route === 'charts') {
    const period = getPeriod(config, today(), app.chartOffset);
    const s = summarizePeriod(app.state, profile, period);
    drawDoughnut(document.getElementById('chart-doughnut'), buildCategorySlices(s, profile));
    drawLine(document.getElementById('chart-line'), buildDailySeries(s, period, today()));
  }
}

/** Show the debug bar when the URL has ?debug=1. */
function renderDebug() {
  const box = document.getElementById('debug');
  if (!DEBUG) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  box.innerHTML = renderDebugBar(today(), Boolean(fakeToday()));
}

/* ------------------------------------------------------------------ */
/* Form reading helpers                                                */
/* ------------------------------------------------------------------ */

/**
 * Read a form's fields as strings.
 * @param {HTMLFormElement} form
 * @returns {Record<string, string>}
 */
function readForm(form) {
  const data = {};
  for (const [key, value] of new FormData(form).entries()) data[key] = String(value);
  return data;
}

/**
 * Validate the child fields (name, avatar, allowance, period).
 * @param {Record<string, string>} data
 * @returns {{errors: Record<string, string>, value: {name: string, avatar: string, allowanceAmount: number, period: string}|null}}
 */
function readChildFields(data) {
  const errors = {};
  const nameError = validateProfileName(data.name);
  if (nameError) errors.name = nameError;
  const amount = parseAmount(data.allowance);
  if (!amount.ok) errors.allowance = amount.error;
  const hasErrors = Object.keys(errors).length > 0;
  return {
    errors,
    value: hasErrors
      ? null
      : {
          name: data.name.trim(),
          avatar: AVATARS.includes(data.avatar) ? data.avatar : AVATARS[0],
          allowanceAmount: amount.value,
          period: data.period === 'monthly' ? 'monthly' : 'weekly',
        },
  };
}

/* ------------------------------------------------------------------ */
/* Click actions                                                       */
/* ------------------------------------------------------------------ */

/** @type {Record<string, (el: HTMLElement, event: Event) => void | Promise<void>>} */
const actions = {
  skip(el, event) {
    event.preventDefault();
    const title = document.querySelector('.screen:not([hidden]) .screen-title');
    (title || document.getElementById('main')).focus();
  },

  'close-sheet'() {
    closeSheet();
  },

  /* Onboarding */
  'ob-choose'(el) {
    app.draft.mode = el.dataset.mode;
    app.draft.step = 2;
    app.notice = '';
    rerenderOnboarding();
  },
  'ob-back'() {
    app.draft.step = Math.max(1, app.draft.step - 1);
    rerenderOnboarding();
  },
  'ob-remove-child'(el) {
    app.draft.children.splice(Number(el.dataset.index), 1);
    rerenderOnboarding();
  },
  'ob-finish'() {
    const childForm = /** @type {HTMLFormElement|null} */ (document.querySelector('form[data-form="ob-child"]'));
    if (childForm && readForm(childForm).name.trim()) {
      // The user typed a child but did not press "Add child": add it for them.
      if (!addDraftChild(childForm, false)) return;
    }
    const slot = document.getElementById('ob-finish-error');
    if (!app.draft.children.length) {
      slot.textContent = 'Please add at least one child.';
      const first = document.getElementById('child-name');
      if (first) first.focus();
      return;
    }
    const state = createFamilyState({ parent: app.draft.profile, children: app.draft.children }, nowIso());
    finishOnboarding(state);
  },

  /* Profiles */
  'switch-profile'(el) {
    if (!app.state || el.dataset.id === app.state.activeProfileId) return;
    app.history.filter = 'all';
    app.chartOffset = 0;
    commit(setActiveProfile(app.state, el.dataset.id));
    const p = getActiveProfile(app.state);
    showToast(`Now using ${p.name}'s profile.`, 'info', 2500);
  },
  'open-child'(el) {
    app.history.filter = 'all';
    app.chartOffset = 0;
    app.state = setActiveProfile(app.state, el.dataset.id);
    persist();
    window.location.hash = '#/home';
  },
  'open-add-child'() {
    if (getChildren(app.state).length >= LIMITS.children) {
      showToast(`A family can have up to ${LIMITS.children} children.`, 'warning');
      return;
    }
    openSheet(renderChildForm({}));
  },
  'edit-child'(el) {
    const child = getProfile(app.state, el.dataset.id);
    if (child) openSheet(renderChildForm({ child }));
  },
  async 'remove-child'(el) {
    const child = getProfile(app.state, el.dataset.id);
    if (!child) return;
    if (getChildren(app.state).length <= 1) {
      showToast('A family needs at least one child. Add another child first, or reset the app.', 'warning', 6000);
      return;
    }
    const ok = await confirmDialog({
      title: `Remove ${child.name}?`,
      message: `This deletes ${child.name}'s expenses, goals and badges. It cannot be undone.`,
      confirmLabel: 'Remove',
    });
    if (!ok) return;
    commit(removeChild(app.state, child.id));
    showToast(`${child.name} was removed.`, 'info');
  },

  /* Expenses */
  'open-add-expense'() {
    openSheet(renderExpenseForm({ profile: getActiveProfile(app.state), today: today() }));
  },
  'edit-expense'(el) {
    const expense = app.state.expenses.find((e) => e.id === el.dataset.id);
    if (expense) openSheet(renderExpenseForm({ profile: getActiveProfile(app.state), today: today(), expense }));
  },
  async 'delete-expense'(el) {
    const expense = app.state.expenses.find((e) => e.id === el.dataset.id);
    if (!expense) return;
    const ok = await confirmDialog({
      title: 'Delete this expense?',
      message: `${expense.note || 'This expense'} (${formatTND(expense.amount)}) will be removed from your history.`,
    });
    if (!ok) return;
    commit(deleteExpense(app.state, expense.id));
    showToast('Expense deleted.', 'info');
  },
  'toggle-inline-category'(el) {
    const panel = document.getElementById('inline-category');
    panel.hidden = !panel.hidden;
    el.setAttribute('aria-expanded', String(!panel.hidden));
    if (!panel.hidden) document.getElementById('inline-cat-name').focus();
  },
  'inline-add-category'() {
    const profile = getActiveProfile(app.state);
    const nameInput = /** @type {HTMLInputElement} */ (document.getElementById('inline-cat-name'));
    const errorSlot = document.getElementById('inline-cat-error');
    const error = validateCategoryName(profile, nameInput.value);
    if (error) {
      errorSlot.textContent = error;
      nameInput.setAttribute('aria-invalid', 'true');
      nameInput.focus();
      return;
    }
    const emojiInput = /** @type {HTMLInputElement|null} */ (document.querySelector('input[name="inlineEmoji"]:checked'));
    const { state, category } = addCustomCategory(app.state, profile.id, {
      name: nameInput.value,
      emoji: emojiInput ? emojiInput.value : CATEGORY_EMOJIS[0],
    });
    commit(state);
    document.getElementById('category-chips').innerHTML = renderCategoryChips(getActiveProfile(app.state), category.id);
    document.getElementById('inline-category').hidden = true;
    nameInput.value = '';
    errorSlot.textContent = '';
    nameInput.removeAttribute('aria-invalid');
    const radio = /** @type {HTMLInputElement|null} */ (document.querySelector(`input[name="category"][value="${category.id}"]`));
    if (radio) radio.focus();
    showToast(`Category "${category.name}" added.`, 'success');
  },

  /* Filters and charts */
  filter(el) {
    app.history.filter = el.dataset.cat;
    render();
    const again = document.querySelector(`[data-action="filter"][data-cat="${CSS.escape(el.dataset.cat)}"]`);
    if (again) again.focus();
  },
  'chart-period'(el) {
    app.chartOffset = Number(el.dataset.offset) || 0;
    render();
    const again = document.querySelector(`[data-action="chart-period"][data-offset="${app.chartOffset}"]`);
    if (again) again.focus();
  },

  /* Goals */
  'open-add-goal'() {
    const profile = getActiveProfile(app.state);
    if (app.state.goals.filter((g) => g.profileId === profile.id && !g.completedAt).length >= LIMITS.activeGoals) {
      showToast(`You can have up to ${LIMITS.activeGoals} active goals.`, 'warning');
      return;
    }
    openSheet(renderGoalForm({}));
  },
  'edit-goal'(el) {
    const goal = app.state.goals.find((g) => g.id === el.dataset.id);
    if (goal) openSheet(renderGoalForm({ goal }));
  },
  'save-to-goal'(el) {
    const goal = app.state.goals.find((g) => g.id === el.dataset.id);
    if (goal) openSheet(renderSaveForm({ goal }));
  },
  async 'delete-goal'(el) {
    const goal = app.state.goals.find((g) => g.id === el.dataset.id);
    if (!goal) return;
    const ok = await confirmDialog({
      title: `Delete "${goal.name}"?`,
      message:
        goal.saved > 0
          ? `The ${formatTND(goal.saved)} you saved stays counted as spent.`
          : 'This goal will be removed.',
    });
    if (!ok) return;
    commit(deleteGoal(app.state, goal.id));
    showToast('Goal deleted.', 'info');
  },

  /* Categories */
  'open-add-category'() {
    const profile = getActiveProfile(app.state);
    if ((profile.customCategories || []).length >= LIMITS.customCategories) {
      showToast(`You can have up to ${LIMITS.customCategories} custom categories.`, 'warning');
      return;
    }
    openSheet(renderCategoryForm({}));
  },
  'edit-category'(el) {
    const profile = getActiveProfile(app.state);
    const category = (profile.customCategories || []).find((c) => c.id === el.dataset.id);
    if (category) openSheet(renderCategoryForm({ category }));
  },
  async 'delete-category'(el) {
    const profile = getActiveProfile(app.state);
    const category = (profile.customCategories || []).find((c) => c.id === el.dataset.id);
    if (!category) return;
    const n = countExpensesInCategory(app.state, profile.id, category.id);
    const ok = await confirmDialog({
      title: `Delete "${category.name}"?`,
      message: n > 0 ? `Its ${n} expense${n === 1 ? '' : 's'} will move to 'Other'.` : 'This category has no expenses.',
    });
    if (!ok) return;
    if (app.history.filter === category.id) app.history.filter = 'all';
    commit(deleteCustomCategory(app.state, profile.id, category.id));
    showToast('Category deleted.', 'info');
  },

  /* Settings */
  async reset() {
    const ok = await confirmDialog({
      title: 'Reset all data?',
      message: 'Every profile, expense, goal and badge on this device will be deleted. This cannot be undone.',
      confirmLabel: 'Reset everything',
      requireText: 'RESET',
    });
    if (!ok) return;
    clearState();
    app.state = null;
    app.draft = freshDraft();
    app.notice = '';
    app.history = { filter: 'all', sort: 'date-desc' };
    app.chartOffset = 0;
    window.location.hash = '#/onboarding';
    render();
    showToast('All data was deleted. You can start again.', 'info');
  },

  /* Debug */
  'debug-clear'() {
    try {
      sessionStorage.removeItem(DEBUG_KEY);
    } catch {
      /* ignore */
    }
    if (app.state) commit(app.state);
    else render();
  },
};

/* ------------------------------------------------------------------ */
/* Onboarding helpers                                                  */
/* ------------------------------------------------------------------ */

/** Re-render the onboarding screen and focus its heading. */
function rerenderOnboarding() {
  render();
  const target = document.querySelector('#screen-onboarding [autofocus]') || document.querySelector('#screen-onboarding .screen-title');
  if (target) target.focus();
}

/**
 * Validate the onboarding child form and add the child to the draft.
 * @param {HTMLFormElement} form
 * @param {boolean} [rerender=true]
 * @returns {boolean} true when the child was added.
 */
function addDraftChild(form, rerender = true) {
  if (app.draft.children.length >= LIMITS.children) return false;
  const { errors, value } = readChildFields(readForm(form));
  if (showFieldErrors(form, errors)) return false;
  app.draft.children.push(value);
  if (rerender) {
    render();
    const next = document.getElementById('child-name');
    if (next) next.focus();
    else document.querySelector('#screen-onboarding .screen-title').focus();
  }
  return true;
}

/**
 * Save the new state and open the right home screen.
 * @param {object} state
 */
function finishOnboarding(state) {
  app.draft = freshDraft();
  app.lastRoute = 'onboarding';
  commit(state);
  const profile = getActiveProfile(app.state);
  showToast(`Welcome to BudgetBuddy, ${profile.name}!`, 'success');
}

/* ------------------------------------------------------------------ */
/* Form submissions                                                    */
/* ------------------------------------------------------------------ */

/** @type {Record<string, (form: HTMLFormElement) => void>} */
const forms = {
  'ob-profile'(form) {
    const data = readForm(form);
    const nameError = validateProfileName(data.name);
    if (showFieldErrors(form, { name: nameError || '' })) return;
    app.draft.profile = { name: data.name.trim(), avatar: AVATARS.includes(data.avatar) ? data.avatar : AVATARS[0] };
    app.draft.step = 3;
    rerenderOnboarding();
  },

  'ob-budget'(form) {
    const amount = parseAmount(readForm(form).amount);
    if (showFieldErrors(form, { amount: amount.ok ? '' : amount.error })) return;
    const state = createStudentState({ ...app.draft.profile, budgetAmount: amount.value }, nowIso());
    finishOnboarding(state);
  },

  'ob-child'(form) {
    addDraftChild(form);
  },

  expense(form) {
    const data = readForm(form);
    const profile = getActiveProfile(app.state);
    const errors = {};
    const amount = parseAmount(data.amount);
    if (!amount.ok) errors.amount = amount.error;
    if (!data.category || !isSelectableCategory(profile, data.category)) errors.category = 'Please choose a category.';
    const note = (data.note || '').trim();
    if (note.length > LIMITS.note) errors.note = `Please keep the note to ${LIMITS.note} characters or fewer.`;
    if (!isValidIsoDate(data.date)) errors.date = 'Please choose a valid date.';
    else if (data.date > today()) errors.date = "The date can't be in the future.";
    if (showFieldErrors(form, errors)) return;

    const fields = { amount: amount.value, category: data.category, note, date: data.date };
    if (form.dataset.id) {
      commit(updateExpense(app.state, form.dataset.id, fields));
      showToast('Expense updated.', 'success');
    } else {
      const result = addExpense(app.state, { profileId: profile.id, ...fields }, nowIso());
      commit(result.state);
      showToast(`Expense added: ${formatTND(amount.value)}.`, 'success');
    }
    closeSheet();
    warnIfOverBudget(profile, data.date);
  },

  goal(form) {
    const data = readForm(form);
    const errors = {};
    const nameError = validateGoalName(data.name);
    if (nameError) errors.name = nameError;
    const target = parseAmount(data.target);
    if (!target.ok) errors.target = target.error;
    if (showFieldErrors(form, errors)) return;
    const fields = { name: data.name, target: target.value, emoji: data.emoji || '' };

    if (form.dataset.id) {
      const result = updateGoal(app.state, form.dataset.id, fields, nowIso());
      closeSheet();
      commit(result.state);
      if (result.completed) celebrateGoal(fields.name);
      else showToast('Goal updated.', 'success');
    } else {
      const result = addGoal(app.state, { profileId: getActiveProfile(app.state).id, ...fields }, nowIso());
      closeSheet();
      commit(result.state);
      showToast(`Goal created: ${fields.name.trim()}.`, 'success');
    }
  },

  save(form) {
    const goal = app.state.goals.find((g) => g.id === form.dataset.id);
    if (!goal) {
      closeSheet();
      return;
    }
    const amount = parseAmount(readForm(form).amount);
    let error = amount.ok ? '' : amount.error;
    const { toGo } = goalProgress(goal);
    if (amount.ok && amount.value > toGo) error = `You only need ${formatTND(toGo)} to reach this goal.`;
    if (showFieldErrors(form, { amount: error })) return;

    const profile = getActiveProfile(app.state);
    const result = saveToGoal(app.state, { goalId: goal.id, amount: amount.value, date: today() }, nowIso());
    closeSheet();
    commit(result.state);
    if (result.completed) celebrateGoal(goal.name);
    else showToast(`${formatTND(amount.value)} added to ${goal.name}.`, 'success');
    warnIfOverBudget(profile, today());
  },

  child(form) {
    const { errors, value } = readChildFields(readForm(form));
    if (showFieldErrors(form, errors)) return;
    const allowance = { amount: value.allowanceAmount, period: value.period };
    if (form.dataset.id) {
      closeSheet();
      commit(updateProfile(app.state, form.dataset.id, { name: value.name, avatar: value.avatar, allowance }));
      showToast(`${value.name}'s profile was updated.`, 'success');
    } else {
      const result = addChild(app.state, { name: value.name, avatar: value.avatar, allowance }, nowIso());
      closeSheet();
      commit(result.state);
      showToast(`${value.name} was added to the family.`, 'success');
    }
  },

  category(form) {
    const data = readForm(form);
    const profile = getActiveProfile(app.state);
    const error = validateCategoryName(profile, data.name, form.dataset.id || null);
    if (showFieldErrors(form, { name: error || '' })) return;
    const emoji = CATEGORY_EMOJIS.includes(data.emoji) ? data.emoji : CATEGORY_EMOJIS[0];
    if (form.dataset.id) {
      closeSheet();
      commit(updateCustomCategory(app.state, profile.id, form.dataset.id, { name: data.name, emoji }));
      showToast('Category updated.', 'success');
    } else {
      const result = addCustomCategory(app.state, profile.id, { name: data.name, emoji });
      closeSheet();
      commit(result.state);
      showToast(`Category "${result.category.name}" added.`, 'success');
    }
  },

  profile(form) {
    const data = readForm(form);
    const profile = getActiveProfile(app.state);
    const errors = {};
    const nameError = validateProfileName(data.name);
    if (nameError) errors.name = nameError;
    const changes = { name: data.name, avatar: AVATARS.includes(data.avatar) ? data.avatar : profile.avatar };
    if (profile.role === 'student') {
      const amount = parseAmount(data.budget);
      if (!amount.ok) errors.budget = amount.error;
      else changes.budget = { amount: amount.value, startDay: Math.min(28, Math.max(1, Number(data.startDay) || 1)) };
    } else if (profile.role === 'child') {
      const amount = parseAmount(data.allowance);
      if (!amount.ok) errors.allowance = amount.error;
      else changes.allowance = { amount: amount.value, period: data.period === 'monthly' ? 'monthly' : 'weekly' };
    }
    if (showFieldErrors(form, errors)) return;
    commit(updateProfile(app.state, profile.id, changes));
    showToast('Your changes are saved.', 'success');
  },

  debug(form) {
    const { date } = readForm(form);
    if (!isValidIsoDate(date)) return;
    try {
      sessionStorage.setItem(DEBUG_KEY, date);
    } catch {
      /* ignore */
    }
    showToast(`Debug: today is now ${date}.`, 'info');
    if (app.state) commit(app.state);
    else render();
  },
};

/**
 * Confetti + toast when a goal is reached.
 * @param {string} name
 */
function celebrateGoal(name) {
  launchConfetti();
  showToast(`🎉 You reached your goal: ${name.trim()}!`, 'success', 5000);
}

/* ------------------------------------------------------------------ */
/* Event wiring                                                        */
/* ------------------------------------------------------------------ */

/**
 * Run a handler and turn any thrown error into a friendly toast (the app never crashes).
 * @param {() => unknown} fn
 */
async function safely(fn) {
  try {
    await fn();
  } catch (error) {
    console.warn('BudgetBuddy:', error);
    showToast(error instanceof Error && error.message ? error.message : 'Something went wrong. Please try again.', 'error', 6000);
  }
}

document.addEventListener('click', (event) => {
  const el = /** @type {HTMLElement|null} */ (event.target instanceof Element ? event.target.closest('[data-action]') : null);
  if (!el || /** @type {HTMLButtonElement} */ (el).disabled) return;
  const handler = actions[el.dataset.action];
  if (handler) safely(() => handler(el, event));
});

document.addEventListener('submit', (event) => {
  const form = /** @type {HTMLFormElement} */ (event.target);
  const handler = forms[form.dataset.form];
  if (!handler) return;
  event.preventDefault();
  safely(() => handler(form));
});

document.addEventListener('change', (event) => {
  const el = /** @type {HTMLSelectElement} */ (event.target);
  if (el.dataset && el.dataset.change === 'sort') {
    app.history.sort = el.value;
    render();
    const again = document.getElementById('sort-select');
    if (again) again.focus();
  }
});

// Clicking the dark backdrop closes the sheet.
document.getElementById('sheet').addEventListener('click', (event) => {
  if (event.target === event.currentTarget) closeSheet();
});

window.addEventListener('hashchange', () => safely(render));

/* ------------------------------------------------------------------ */
/* Start                                                               */
/* ------------------------------------------------------------------ */

/** Load saved data and draw the first screen. */
function start() {
  const { state, status } = loadState();
  if (status === 'unavailable' || !isStorageAvailable()) setStorageBanner(true);
  if (status === 'corrupt') app.notice = "We couldn't read your saved data, so let's start fresh.";
  if (state) {
    // Periods may have ended since the last visit: check badges, save quietly.
    const result = checkBadges(state, today(), nowIso());
    app.state = result.state;
    if (result.earned.length) persist();
    render();
    announceBadges(result.earned);
  } else {
    render();
  }
}

safely(start);
