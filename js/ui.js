/**
 * @module ui
 * Rendering: functions that turn the state into HTML for each screen, plus small DOM helpers
 * (toasts, dialogs, confetti, inline form errors). No business rules live here.
 */

import { formatTND, toInputValue } from './money.js';
import {
  AVATARS,
  CATEGORY_EMOJIS,
  GOAL_EMOJIS,
  LIMITS,
  SAVINGS_CATEGORY,
  activeGoals,
  addDays,
  completedGoals,
  countExpensesInCategory,
  daysBetween,
  getActiveProfile,
  getBudgetConfig,
  getCategoryInfo,
  getChildren,
  getPeriod,
  goalProgress,
  listCategories,
  parseIsoDate,
  summarizePeriod,
} from './state.js';
import { BADGES, findEarned } from './badges.js';
import { buildCategorySlices, describeSlices } from './charts.js';

/* ------------------------------------------------------------------ */
/* Tips                                                                */
/* ------------------------------------------------------------------ */

/** 20 one-sentence money tips for young people. One is shown per day. */
export const TIPS = Object.freeze([
  "Wait 24 hours before buying something you didn't plan.",
  'Write down every expense, even the small ones, because they add up.',
  'Save a little first, then spend what is left.',
  'Before you buy, ask yourself: do I need it, or do I just want it?',
  'Compare prices in two shops before you buy something big.',
  'Bring a snack from home and keep your food money for later.',
  'Saving is easier when you know exactly what you are saving for.',
  'Small treats every day can cost more than one big thing each month.',
  'Check how much money you have left before you go out with friends.',
  'Count your cash before you pay, so you always know what you have.',
  "Sell or swap things you don't use any more.",
  "A gift doesn't have to be expensive to be special.",
  'If you go over your budget, just plan a little better next time.',
  'Share costs with friends, like one big pizza instead of three small ones.',
  "Use Wi-Fi when you can, so your phone credit lasts longer.",
  'Buy school supplies early, before the rush and the higher prices.',
  'Keep your receipt in case you need to return something.',
  'Free fun counts too: parks, libraries and sports with friends.',
  'Celebrate when you reach a goal, because you earned it!',
  'Talk about money with your family; questions are always welcome.',
]);

/**
 * The tip for a given day (changes every day, cycles through all 20).
 * @param {string} today "YYYY-MM-DD"
 * @returns {string}
 */
export function tipForDate(today) {
  const [y, m, d] = today.split('-').map(Number);
  const dayNumber = Math.floor(Date.UTC(y, m - 1, d) / 86400000);
  return TIPS[((dayNumber % TIPS.length) + TIPS.length) % TIPS.length];
}

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */

/**
 * Escape text for safe use inside HTML.
 * @param {unknown} value
 * @returns {string}
 */
export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

/**
 * "1 expense" / "3 expenses".
 * @param {number} n
 * @param {string} word
 * @returns {string}
 */
function plural(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

const ICON_PATHS = {
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
  history: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/>',
  charts: '<path d="M3 20h18"/><path d="M6 16v-5M11 16V6M16 16v-8M20 16v-3"/>',
  goals: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  badges: '<circle cx="12" cy="9" r="6"/><path d="M8.5 13.5L7 21l5-3 5 3-1.5-7.5"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1"/>',
  family: '<circle cx="9" cy="7" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M15 20c0-2 1-4 3-4s3 2 3 4"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
};

/**
 * Inline SVG icon (decorative: hidden from screen readers).
 * @param {keyof ICON_PATHS} name
 * @returns {string}
 */
export function icon(name) {
  return `<svg class="icon" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICON_PATHS[name]}</svg>`;
}

/**
 * Short date, e.g. "7 Dec".
 * @param {string} iso
 * @returns {string}
 */
export function shortDate(iso) {
  return parseIsoDate(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/**
 * Day heading: "Today", "Yesterday" or "Monday 7 December".
 * @param {string} iso
 * @param {string} today
 * @returns {string}
 */
function dayHeading(iso, today) {
  if (iso === today) return 'Today';
  if (iso === addDays(today, -1)) return 'Yesterday';
  const d = parseIsoDate(iso);
  const options = { weekday: 'long', day: 'numeric', month: 'long' };
  if (d.getFullYear() !== parseIsoDate(today).getFullYear()) options.year = 'numeric';
  return d.toLocaleDateString('en-GB', options);
}

/**
 * Period dates, e.g. "1 Dec – 31 Dec 2026".
 * @param {{start: string, end: string}} period
 * @returns {string}
 */
export function formatPeriod(period) {
  const end = parseIsoDate(period.end).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  return `${shortDate(period.start)} – ${end}`;
}

/**
 * "week" or "month" for a budget config.
 * @param {{period: string}} config
 * @returns {string}
 */
function unitWord(config) {
  return config.period === 'weekly' ? 'week' : 'month';
}

/**
 * Screen heading that receives focus on navigation.
 * @param {string} text
 * @returns {string}
 */
function screenTitle(text) {
  return `<h1 class="screen-title" tabindex="-1">${text}</h1>`;
}

/**
 * Text input with label and an error slot.
 * @param {{id: string, name: string, label: string, value?: string, hint?: string, attrs?: string}} f
 * @returns {string}
 */
function textField({ id, name, label, value = '', hint = '', attrs = '' }) {
  const describedBy = [hint ? `${id}-hint` : '', `${id}-error`].filter(Boolean).join(' ');
  return `<div class="field">
    <label for="${id}">${label}</label>
    ${hint ? `<p class="hint" id="${id}-hint">${hint}</p>` : ''}
    <input id="${id}" name="${name}" type="text" value="${esc(value)}" aria-describedby="${describedBy}" ${attrs}>
    <p class="field-error" id="${id}-error" data-error-for="${name}"></p>
  </div>`;
}

/**
 * Amount input (text + decimal keyboard, so we can show our own friendly errors).
 * @param {{id: string, name?: string, label: string, value?: number|null, hint?: string, autofocus?: boolean}} f
 * @returns {string}
 */
function amountField({ id, name = 'amount', label, value = null, hint = '', autofocus = false }) {
  return textField({
    id,
    name,
    label,
    hint,
    value: value ? toInputValue(value) : '',
    attrs: `inputmode="decimal" autocomplete="off" placeholder="12.500"${autofocus ? ' autofocus' : ''}`,
  });
}

/**
 * Group of emoji radio buttons.
 * @param {{name: string, legend: string, options: readonly string[], selected: string, allowNone?: boolean}} f
 * @returns {string}
 */
function emojiPicker({ name, legend, options, selected, allowNone = false }) {
  const none = allowNone
    ? `<label class="emoji-choice"><input type="radio" name="${name}" value="" ${!selected ? 'checked' : ''}><span class="emoji-none">None</span></label>`
    : '';
  const items = options
    .map(
      (o) => `<label class="emoji-choice"><input type="radio" name="${name}" value="${esc(o)}" ${o === selected ? 'checked' : ''}><span>${esc(o)}</span></label>`,
    )
    .join('');
  return `<fieldset class="field"><legend>${legend}</legend><div class="emoji-grid">${none}${items}</div>
    <p class="field-error" data-error-for="${name}"></p></fieldset>`;
}

/**
 * Weekly / monthly radio buttons.
 * @param {string} name
 * @param {string} selected
 * @returns {string}
 */
function periodPicker(name, selected) {
  const opt = (value, label) =>
    `<label class="seg-choice"><input type="radio" name="${name}" value="${value}" ${selected === value ? 'checked' : ''}><span>${label}</span></label>`;
  return `<fieldset class="field"><legend>How often?</legend><div class="seg-group">${opt('weekly', 'Every week')}${opt('monthly', 'Every month')}</div></fieldset>`;
}

/**
 * Progress bar for a budget.
 * @param {number} spent
 * @param {number} budget
 * @param {string} level ok | warn | over
 * @param {string} label Accessible name.
 * @returns {string}
 */
function progressBar(spent, budget, level, label) {
  const pct = budget > 0 ? Math.round((spent * 100) / budget) : 0;
  return `<div class="progress progress-${level}" role="progressbar" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(100, pct)}" aria-valuetext="${pct}% of the budget used">
    <span class="progress-fill" style="width:${Math.min(100, pct)}%"></span></div>`;
}

/**
 * Progress ring for a goal.
 * @param {number} pct 0..100
 * @param {number} [size=88]
 * @returns {string}
 */
function progressRing(pct, size = 88) {
  const r = 36;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - pct / 100);
  return `<div class="ring" style="width:${size}px;height:${size}px" role="img" aria-label="${pct}% saved">
    <svg viewBox="0 0 88 88" width="${size}" height="${size}" aria-hidden="true" focusable="false">
      <circle cx="44" cy="44" r="${r}" class="ring-track"/>
      <circle cx="44" cy="44" r="${r}" class="ring-fill" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}" transform="rotate(-90 44 44)"/>
    </svg><span class="ring-text" aria-hidden="true">${pct}%</span></div>`;
}

/**
 * Round coloured bubble with a category emoji.
 * @param {{emoji: string, color: string}} cat
 * @returns {string}
 */
function categoryBubble(cat) {
  return `<span class="cat-bubble" style="--cat:${esc(cat.color)}" aria-hidden="true">${esc(cat.emoji)}</span>`;
}

/**
 * Empty state block.
 * @param {string} emoji
 * @param {string} text
 * @param {string} [extra] Extra HTML (a button).
 * @returns {string}
 */
function emptyState(emoji, text, extra = '') {
  return `<div class="empty"><span class="empty-emoji" aria-hidden="true">${emoji}</span><p>${text}</p>${extra}</div>`;
}

/* ------------------------------------------------------------------ */
/* Header and navigation                                               */
/* ------------------------------------------------------------------ */

/**
 * Header: logo and (in family mode) the profile switcher.
 * @param {object|null} state
 * @returns {string}
 */
export function renderHeader(state) {
  const logo = `<span class="logo"><img src="assets/icons/logo.svg" alt="" width="32" height="32"><span class="logo-text">BudgetBuddy</span></span>`;
  const note = `<p class="header-note"><span aria-hidden="true">✨</span> Snapshot created especially for Miss Ajbouni's presentation</p>`;
  if (!state) return `${logo}${note}`;
  const active = getActiveProfile(state);
  if (state.mode !== 'family') {
    return `${logo}${note}<span class="me"><span class="me-avatar" aria-hidden="true">${esc(active.avatar)}</span><span class="me-name">${esc(active.name)}</span></span>`;
  }
  const buttons = state.profiles
    .map((p) => {
      const role = p.role === 'parent' ? ', parent' : '';
      return `<button type="button" class="avatar-btn" data-action="switch-profile" data-id="${esc(p.id)}" aria-pressed="${p.id === active.id}" title="${esc(p.name)}">
        <span aria-hidden="true">${esc(p.avatar)}</span><span class="sr-only">${esc(p.name)}${role}</span></button>`;
    })
    .join('');
  return `${logo}${note}<div class="switcher" role="group" aria-label="Switch profile. Active: ${esc(active.name)}">${buttons}</div>`;
}

/**
 * Bottom tab bar (mobile) / left sidebar (desktop).
 * @param {object} state
 * @param {string} route
 * @returns {string}
 */
export function renderNav(state, route) {
  const profile = getActiveProfile(state);
  const items =
    profile.role === 'parent'
      ? [['family', 'Family'], ['settings', 'Settings']]
      : [['home', 'Home'], ['history', 'History'], ['charts', 'Charts', true], ['goals', 'Goals'], ['badges', 'Badges'], ['settings', 'Settings']];
  return items
    .map(
      ([key, label, desktopOnly]) =>
        `<a href="#/${key}" class="nav-link${desktopOnly ? ' nav-desktop-only' : ''}"${route === key ? ' aria-current="page"' : ''}>${icon(key)}<span>${label}</span></a>`,
    )
    .join('');
}

/* ------------------------------------------------------------------ */
/* Onboarding                                                          */
/* ------------------------------------------------------------------ */

/**
 * Onboarding wizard (3 short steps).
 * @param {{step: number, mode: string|null, profile: {name: string, avatar: string}, budget: number|null, children: object[]}} draft
 * @param {string} [notice] Message shown on step 1 (e.g. data could not be read).
 * @returns {string}
 */
export function renderOnboarding(draft, notice = '') {
  const progress = `<div class="steps-wrap"><ol class="steps">${[1, 2, 3]
    .map((n) => `<li class="${n < draft.step ? 'done' : ''}${n === draft.step ? ' current' : ''}"${n === draft.step ? ' aria-current="step"' : ''}><span class="sr-only">Step ${n}</span></li>`)
    .join('')}</ol><p class="step-label">Step ${draft.step} of 3</p></div>`;

  if (draft.step === 1) {
    return `<div class="onboarding">${progress}
      ${notice ? `<p class="notice" role="status">${esc(notice)}</p>` : ''}
      <img class="ob-logo" src="assets/icons/logo.svg" alt="" width="72" height="72">
      ${screenTitle('Who will use BudgetBuddy?')}
      <p class="lead">Learn to budget, track your spending and save for your goals. Everything stays on this device.</p>
      <div class="choice-cards">
        <button type="button" class="choice-card" data-action="ob-choose" data-mode="student">
          <span class="choice-emoji" aria-hidden="true">🎓</span><span class="choice-title">I'm a student</span>
          <span class="choice-text">I manage my own monthly budget.</span></button>
        <button type="button" class="choice-card" data-action="ob-choose" data-mode="family">
          <span class="choice-emoji" aria-hidden="true">👨‍👩‍👧</span><span class="choice-title">We're a family</span>
          <span class="choice-text">A parent helps children manage their allowance.</span></button>
      </div></div>`;
  }

  const back = `<button type="button" class="btn btn-secondary" data-action="ob-back">Back</button>`;

  if (draft.step === 2) {
    const isFamily = draft.mode === 'family';
    return `<div class="onboarding">${progress}
      ${screenTitle(isFamily ? 'Hello! Who is the parent?' : 'Nice to meet you! Who are you?')}
      <form data-form="ob-profile" class="card form" novalidate>
        ${textField({ id: 'ob-name', name: 'name', label: isFamily ? "Parent's name" : 'Your name', value: draft.profile.name, attrs: `maxlength="${LIMITS.profileName}" autocomplete="given-name" autofocus` })}
        ${emojiPicker({ name: 'avatar', legend: 'Pick an avatar', options: AVATARS, selected: draft.profile.avatar })}
        <div class="btn-row">${back}<button type="submit" class="btn btn-primary">Next</button></div>
      </form></div>`;
  }

  if (draft.mode === 'student') {
    return `<div class="onboarding">${progress}
      ${screenTitle("What's your monthly budget?")}
      <form data-form="ob-budget" class="card form" novalidate>
        ${amountField({ id: 'ob-budget', label: 'Monthly budget (TND)', value: draft.budget, hint: 'The money you can spend each month, for example 300.000.', autofocus: true })}
        <div class="btn-row">${back}<button type="submit" class="btn btn-primary">Start</button></div>
      </form></div>`;
  }

  const list = draft.children.length
    ? `<ul class="ob-children">${draft.children
        .map(
          (c, i) => `<li><span class="ob-child-avatar" aria-hidden="true">${esc(c.avatar)}</span>
          <span class="ob-child-text"><strong>${esc(c.name)}</strong><span>${formatTND(c.allowanceAmount)} every ${c.period === 'weekly' ? 'week' : 'month'}</span></span>
          <button type="button" class="icon-btn" data-action="ob-remove-child" data-index="${i}" aria-label="Remove ${esc(c.name)}">${icon('close')}</button></li>`,
        )
        .join('')}</ul>`
    : '<p class="hint">Add at least one child.</p>';
  const full = draft.children.length >= LIMITS.children;
  const form = full
    ? `<p class="hint">A family can have up to ${LIMITS.children} children.</p>`
    : `<form data-form="ob-child" class="card form" novalidate>
        <h2>Add a child</h2>
        ${childFields({})}
        <button type="submit" class="btn btn-secondary btn-block">${icon('plus')} Add child</button>
      </form>`;
  return `<div class="onboarding">${progress}
    ${screenTitle('Add your children')}
    ${list}${form}
    <p class="field-error" id="ob-finish-error" data-error-for="finish"></p>
    <div class="btn-row">${back}<button type="button" class="btn btn-primary" data-action="ob-finish">Finish</button></div>
  </div>`;
}

/**
 * Name, avatar, allowance and period fields for a child (used in onboarding and the child form).
 * @param {{name?: string, avatar?: string, allowance?: {amount: number, period: string}}} child
 * @returns {string}
 */
function childFields(child) {
  return `${textField({ id: 'child-name', name: 'name', label: "Child's name", value: child.name || '', attrs: `maxlength="${LIMITS.profileName}" autocomplete="off"` })}
    ${emojiPicker({ name: 'avatar', legend: 'Avatar', options: AVATARS, selected: child.avatar || AVATARS[1] })}
    ${amountField({ id: 'child-allowance', name: 'allowance', label: 'Allowance (TND)', value: child.allowance ? child.allowance.amount : null })}
    ${periodPicker('period', child.allowance ? child.allowance.period : 'weekly')}`;
}

/* ------------------------------------------------------------------ */
/* Shared pieces: expense rows, goal cards                              */
/* ------------------------------------------------------------------ */

/**
 * One expense in a list.
 * @param {object} state
 * @param {object} profile
 * @param {object} e Expense.
 * @param {{showDate?: boolean, actions?: boolean, today?: string}} [options]
 * @returns {string}
 */
function expenseRow(state, profile, e, { showDate = false, actions = true } = {}) {
  const cat = getCategoryInfo(profile, e.category);
  const isSavings = e.category === SAVINGS_CATEGORY.key;
  let title = e.note || cat.label;
  let sub = e.note ? cat.label : '';
  if (isSavings) {
    const goal = state.goals.find((g) => g.id === e.goalId);
    title = goal ? `Savings: ${goal.name}` : 'Savings: deleted goal';
    sub = 'Savings';
  }
  if (showDate) sub = sub ? `${sub} · ${shortDate(e.date)}` : shortDate(e.date);
  let actionHtml = '';
  if (actions && !isSavings) {
    actionHtml = `<div class="row-actions">
      <button type="button" class="icon-btn" data-action="edit-expense" data-id="${esc(e.id)}" aria-label="Edit ${esc(title)}, ${formatTND(e.amount)}">${icon('edit')}</button>
      <button type="button" class="icon-btn" data-action="delete-expense" data-id="${esc(e.id)}" aria-label="Delete ${esc(title)}, ${formatTND(e.amount)}">${icon('trash')}</button></div>`;
  }
  return `<li class="expense-row${actionHtml ? ' has-actions' : ''}">${categoryBubble(cat)}
    <div class="row-main"><p class="row-title">${esc(title)}</p>${sub ? `<p class="row-sub">${esc(sub)}</p>` : ''}</div>
    <p class="row-amount">${formatTND(e.amount)}</p>${actionHtml}</li>`;
}

/**
 * Card for an active goal.
 * @param {object} goal
 * @param {{compact?: boolean}} [options]
 * @returns {string}
 */
function goalCard(goal, { compact = false } = {}) {
  const { pct, toGo } = goalProgress(goal);
  const name = `${goal.emoji ? `${esc(goal.emoji)} ` : ''}${esc(goal.name)}`;
  const actions = compact
    ? `<button type="button" class="btn btn-primary" data-action="save-to-goal" data-id="${esc(goal.id)}">Add to savings</button>`
    : `<button type="button" class="btn btn-primary" data-action="save-to-goal" data-id="${esc(goal.id)}">Add to savings</button>
       <button type="button" class="icon-btn" data-action="edit-goal" data-id="${esc(goal.id)}" aria-label="Edit goal ${esc(goal.name)}">${icon('edit')}</button>
       <button type="button" class="icon-btn" data-action="delete-goal" data-id="${esc(goal.id)}" aria-label="Delete goal ${esc(goal.name)}">${icon('trash')}</button>`;
  return `<article class="goal-card">
    ${progressRing(pct)}
    <div class="goal-info">
      <h3>${name}</h3>
      <p class="goal-saved">${formatTND(goal.saved)} saved of ${formatTND(goal.target)}</p>
      <p class="goal-togo"><strong>${formatTND(toGo)} to go</strong></p>
    </div>
    <div class="goal-actions">${actions}</div>
  </article>`;
}

/* ------------------------------------------------------------------ */
/* Screens                                                             */
/* ------------------------------------------------------------------ */

/**
 * Dashboard of a student or child.
 * @param {{state: object, today: string, chartsReady: boolean}} ctx
 * @returns {string}
 */
export function renderHome({ state, today, chartsReady }) {
  const profile = getActiveProfile(state);
  const config = getBudgetConfig(profile);
  const period = getPeriod(config, today);
  const s = summarizePeriod(state, profile, period);
  const unit = unitWord(config);
  const pct = s.budget ? Math.round((s.spent * 100) / s.budget) : 0;
  const daysLeft = daysBetween(today, period.end) + 1;

  let message = '';
  if (s.level === 'over') {
    message = `<p class="hero-msg">That's okay! Try to spend a little less until the end of the ${unit}. A new ${unit} is a fresh start.</p>`;
  } else if (s.level === 'warn') {
    message = `<p class="hero-msg">Heads up: you've used ${pct}% of your budget. Take it slow.</p>`;
  }

  const hero = `<section class="hero hero-${s.level}" aria-labelledby="hero-label">
    <p class="hero-label" id="hero-label">${s.left >= 0 ? `Money left this ${unit}` : 'Over your budget by'}</p>
    <p class="hero-amount">${formatTND(Math.abs(s.left))}</p>
    ${progressBar(s.spent, s.budget, s.level, 'Budget used')}
    <p class="hero-meta">Spent <strong>${formatTND(s.spent)}</strong> of ${formatTND(s.budget)} (${pct}%)</p>
    <p class="hero-meta">${formatPeriod(period)} · ${daysLeft === 1 ? 'last day' : `${daysLeft} days left`}</p>
    ${message}
  </section>`;

  const slices = buildCategorySlices(s, profile);
  let chart;
  if (!slices.length) chart = emptyState('🥧', `No spending yet this ${unit}. Add an expense to see your chart.`);
  else if (!chartsReady) chart = chartsOfflineNotice();
  else chart = `<div class="chart-box chart-box-mini"><canvas id="chart-mini" role="img" aria-label="${esc(describeSlices(slices))}"></canvas></div>`;

  const goals = activeGoals(state, profile.id);
  const goalSection = goals.length
    ? `${goalCard(goals[0], { compact: true })}<a class="link-more" href="#/goals">All goals →</a>`
    : emptyState('🎯', 'Save for something special.', `<button type="button" class="btn btn-secondary" data-action="open-add-goal">Create a goal</button>`);

  const recent = state.expenses
    .filter((e) => e.profileId === profile.id)
    .sort((a, b) => b.date.localeCompare(a.date) || String(b.createdAt).localeCompare(String(a.createdAt)))
    .slice(0, 5);
  const recentHtml = recent.length
    ? `<ul class="expense-list">${recent.map((e) => expenseRow(state, profile, e, { showDate: true, actions: false })).join('')}</ul><a class="link-more" href="#/history">See all expenses →</a>`
    : emptyState('🧾', 'No expenses yet. Your first one is just a tap away!');

  return `${screenTitle(`Hi ${esc(profile.name)} <span aria-hidden="true">${esc(profile.avatar)}</span>`)}
    ${hero}
    <button type="button" class="btn btn-primary btn-big btn-block" data-action="open-add-expense">${icon('plus')} Add expense</button>
    <section class="card tip" aria-labelledby="tip-title"><h2 id="tip-title"><span aria-hidden="true">💡</span> Tip of the day</h2><p>${esc(tipForDate(today))}</p></section>
    <div class="grid-2">
      <section class="card" aria-labelledby="mini-chart-title"><h2 id="mini-chart-title">Where your money goes</h2>${chart}<a class="link-more" href="#/charts">See all charts →</a></section>
      <section class="card" aria-labelledby="goal-title"><h2 id="goal-title">My goal</h2>${goalSection}</section>
    </div>
    <section class="card" aria-labelledby="recent-title"><h2 id="recent-title">Latest expenses</h2>${recentHtml}</section>`;
}

/**
 * Message shown when Chart.js could not load.
 * @returns {string}
 */
function chartsOfflineNotice() {
  return emptyState('📶', 'Charts need an internet connection to load. Your data is safe.');
}

/**
 * History screen: filter chips, sort menu and the list.
 * @param {{state: object, today: string, view: {filter: string, sort: string}}} ctx
 * @returns {string}
 */
export function renderHistory({ state, today, view }) {
  const profile = getActiveProfile(state);
  const categories = [...listCategories(profile), SAVINGS_CATEGORY];
  const all = state.expenses.filter((e) => e.profileId === profile.id);
  const list = view.filter === 'all' ? all : all.filter((e) => e.category === view.filter);

  const byCreated = (a, b) => String(a.createdAt).localeCompare(String(b.createdAt));
  const sorters = {
    'date-desc': (a, b) => b.date.localeCompare(a.date) || byCreated(b, a),
    'date-asc': (a, b) => a.date.localeCompare(b.date) || byCreated(a, b),
    'amount-desc': (a, b) => b.amount - a.amount || b.date.localeCompare(a.date),
    'amount-asc': (a, b) => a.amount - b.amount || b.date.localeCompare(a.date),
  };
  const sorted = [...list].sort(sorters[view.sort] || sorters['date-desc']);

  const chip = (key, label, emoji) =>
    `<button type="button" class="filter-chip" data-action="filter" data-cat="${esc(key)}" aria-pressed="${view.filter === key}">${emoji ? `<span aria-hidden="true">${esc(emoji)}</span> ` : ''}${esc(label)}</button>`;
  const chips = `<div class="filter-row" role="group" aria-label="Filter by category">${chip('all', 'All', '')}${categories.map((c) => chip(c.key, c.label, c.emoji)).join('')}</div>`;

  const sortOptions = [
    ['date-desc', 'Newest first'],
    ['date-asc', 'Oldest first'],
    ['amount-desc', 'Highest amount'],
    ['amount-asc', 'Lowest amount'],
  ]
    .map(([v, l]) => `<option value="${v}"${view.sort === v ? ' selected' : ''}>${l}</option>`)
    .join('');
  const total = sorted.reduce((sum, e) => sum + e.amount, 0);
  const toolbar = `<div class="toolbar"><p class="muted">${plural(sorted.length, 'expense')} · ${formatTND(total)}</p>
    <div class="sort"><label for="sort-select">Sort by</label><select id="sort-select" data-change="sort">${sortOptions}</select></div></div>`;

  let body;
  if (!all.length) {
    body = emptyState('🧾', 'No expenses yet. Add your first one!');
  } else if (!sorted.length) {
    body = emptyState('🔍', 'No expenses in this category yet.');
  } else if (view.sort.startsWith('date')) {
    const groups = [];
    for (const e of sorted) {
      const last = groups[groups.length - 1];
      if (last && last.date === e.date) last.items.push(e);
      else groups.push({ date: e.date, items: [e] });
    }
    body = groups
      .map((g) => {
        const dayTotal = g.items.reduce((sum, e) => sum + e.amount, 0);
        return `<section class="day-group"><h2 class="day-title"><span>${esc(dayHeading(g.date, today))}</span><span class="day-total">${formatTND(dayTotal)}</span></h2>
          <ul class="expense-list">${g.items.map((e) => expenseRow(state, profile, e)).join('')}</ul></section>`;
      })
      .join('');
  } else {
    body = `<ul class="expense-list">${sorted.map((e) => expenseRow(state, profile, e, { showDate: true })).join('')}</ul>`;
  }

  return `<div class="title-row">${screenTitle('History')}
      <button type="button" class="btn btn-primary" data-action="open-add-expense">${icon('plus')} Add</button></div>
    ${chips}${toolbar}
    <div class="card list-card">${body}</div>
    <p class="hint">Savings can't be edited or deleted here: they belong to your goals.</p>`;
}

/**
 * Charts screen. Canvases are filled in by app.js after this HTML is on the page.
 * @param {{state: object, today: string, offset: number, chartsReady: boolean}} ctx
 * @returns {string}
 */
export function renderCharts({ state, today, offset, chartsReady }) {
  const profile = getActiveProfile(state);
  const config = getBudgetConfig(profile);
  const unit = unitWord(config);
  const period = getPeriod(config, today, offset);
  const s = summarizePeriod(state, profile, period);
  const slices = buildCategorySlices(s, profile);

  const seg = `<div class="segmented" role="group" aria-label="Choose period">
    <button type="button" data-action="chart-period" data-offset="0" aria-pressed="${offset === 0}">This ${unit}</button>
    <button type="button" data-action="chart-period" data-offset="-1" aria-pressed="${offset === -1}">Previous ${unit}</button></div>`;
  const summary = `<p class="muted">${formatPeriod(period)} · Spent ${formatTND(s.spent)} of ${formatTND(s.budget)}</p>`;

  let body;
  if (!s.expenses.length) {
    body = `<div class="card">${emptyState('📊', `No expenses in this ${unit} yet. Your charts will appear here.`)}</div>`;
  } else if (!chartsReady) {
    body = `<div class="card">${chartsOfflineNotice()}</div>`;
  } else {
    const rows = slices.map((sl) => `<li><span class="dot" style="--cat:${esc(sl.color)}" aria-hidden="true"></span>${esc(sl.label)}<span>${formatTND(sl.value)}</span></li>`).join('');
    body = `<div class="grid-2">
      <section class="card" aria-labelledby="pie-title"><h2 id="pie-title">Spending by category</h2>
        <div class="chart-box"><canvas id="chart-doughnut" role="img" aria-label="${esc(describeSlices(slices))}"></canvas></div>
        <ul class="legend-list">${rows}</ul></section>
      <section class="card" aria-labelledby="line-title"><h2 id="line-title">Spending per day</h2>
        <p class="hint">The dashed line shows spending the same amount every day.</p>
        <div class="chart-box"><canvas id="chart-line" role="img" aria-label="Line chart of your spending per day, compared with even spending of ${formatTND(Math.round(s.budget / (daysBetween(period.start, period.end) + 1)))} per day."></canvas></div></section>
    </div>`;
  }
  return `${screenTitle('Charts')}${seg}${summary}${body}`;
}

/**
 * Goals screen.
 * @param {{state: object}} ctx
 * @returns {string}
 */
export function renderGoals({ state }) {
  const profile = getActiveProfile(state);
  const active = activeGoals(state, profile.id);
  const done = completedGoals(state, profile.id);
  const full = active.length >= LIMITS.activeGoals;

  const addBtn = `<button type="button" class="btn btn-primary" data-action="open-add-goal"${full ? ' disabled aria-describedby="goal-limit"' : ''}>${icon('plus')} New goal</button>`;
  const activeHtml = active.length
    ? `<div class="goal-list">${active.map((g) => `<div class="card">${goalCard(g)}</div>`).join('')}</div>`
    : `<div class="card">${emptyState('🎯', 'No goals yet. What would you like to save for?')}</div>`;
  const doneHtml = done.length
    ? `<ul class="done-list">${done
        .map(
          (g) => `<li><span class="done-emoji" aria-hidden="true">${esc(g.emoji || '🏆')}</span><div><strong>${esc(g.name)}</strong>
          <p class="muted">${formatTND(g.target)} · completed ${shortDate(String(g.completedAt).slice(0, 10))}</p></div></li>`,
        )
        .join('')}</ul>`
    : '<p class="muted">Your completed goals will appear here.</p>';

  return `<div class="title-row">${screenTitle('Savings goals')}${addBtn}</div>
    <p class="muted">Money you put into a goal counts as spent in your budget. You can have up to ${LIMITS.activeGoals} active goals.</p>
    ${full ? `<p class="hint" id="goal-limit">You can have up to ${LIMITS.activeGoals} active goals. Finish or delete one to add another.</p>` : ''}
    ${activeHtml}
    <section class="card" aria-labelledby="done-title"><h2 id="done-title">Completed goals</h2>${doneHtml}</section>`;
}

/**
 * Badges screen.
 * @param {{state: object}} ctx
 * @returns {string}
 */
export function renderBadges({ state }) {
  const profile = getActiveProfile(state);
  const count = BADGES.filter((b) => findEarned(state, profile.id, b.id)).length;
  const items = BADGES.map((b) => {
    const earned = findEarned(state, profile.id, b.id);
    const status = earned
      ? `<p class="badge-status">Earned ${shortDate(String(earned.earnedAt).slice(0, 10))}</p>`
      : `<p class="badge-status"><span class="sr-only">Locked. </span>${esc(b.hint)}</p>`;
    return `<li class="badge-card${earned ? ' earned' : ' locked'}"><span class="badge-emoji" aria-hidden="true">${earned ? b.emoji : '🔒'}</span>
      <h2>${esc(b.name)}</h2>${status}</li>`;
  }).join('');
  return `${screenTitle('My badges')}<p class="muted">${count} of ${BADGES.length} badges earned. Keep going!</p>
    <ul class="badge-grid">${items}</ul>`;
}

/**
 * Family overview (parent only): one card per child.
 * @param {{state: object, today: string}} ctx
 * @returns {string}
 */
export function renderFamily({ state, today }) {
  const parent = getActiveProfile(state);
  const children = getChildren(state);
  const full = children.length >= LIMITS.children;
  const cards = children
    .map((child) => {
      const config = getBudgetConfig(child);
      const unit = unitWord(config);
      const s = summarizePeriod(state, child, getPeriod(config, today));
      const goal = activeGoals(state, child.id)[0];
      const goalLine = goal
        ? `${goal.emoji ? `${esc(goal.emoji)} ` : ''}${esc(goal.name)} · ${goalProgress(goal).pct}%`
        : 'No active goal';
      return `<li class="card child-card">
        <div class="child-head"><span class="child-avatar" aria-hidden="true">${esc(child.avatar)}</span>
          <div><h2>${esc(child.name)}</h2><p class="muted">Allowance: ${formatTND(child.allowance.amount)} per ${unit}</p></div></div>
        ${progressBar(s.spent, s.budget, s.level, `${child.name}'s budget used`)}
        <dl class="child-stats">
          <div><dt>Spent this ${unit}</dt><dd>${formatTND(s.spent)}</dd></div>
          <div><dt>${s.left >= 0 ? 'Left' : 'Over by'}</dt><dd class="${s.left < 0 ? 'over' : ''}">${formatTND(Math.abs(s.left))}</dd></div>
          <div class="wide"><dt>Active goal</dt><dd>${goalLine}</dd></div>
        </dl>
        <div class="btn-row child-actions">
          <button type="button" class="btn btn-primary" data-action="open-child" data-id="${esc(child.id)}"><span>Open<span class="sr-only"> ${esc(child.name)}'s</span> dashboard</span></button>
          <button type="button" class="icon-btn" data-action="edit-child" data-id="${esc(child.id)}" aria-label="Edit ${esc(child.name)}">${icon('edit')}</button>
          <button type="button" class="icon-btn" data-action="remove-child" data-id="${esc(child.id)}" aria-label="Remove ${esc(child.name)}">${icon('trash')}</button>
        </div></li>`;
    })
    .join('');
  return `<div class="title-row">${screenTitle(`Hi ${esc(parent.name)} <span aria-hidden="true">${esc(parent.avatar)}</span>`)}
      <button type="button" class="btn btn-primary" data-action="open-add-child"${full ? ' disabled aria-describedby="child-limit"' : ''}>${icon('plus')} Add child</button></div>
    <p class="muted">Family overview. To help a child add an expense, open their dashboard.</p>
    ${full ? `<p class="hint" id="child-limit">A family can have up to ${LIMITS.children} children.</p>` : ''}
    <ul class="child-list">${cards}</ul>`;
}

/**
 * Settings screen.
 * @param {{state: object}} ctx
 * @returns {string}
 */
export function renderSettings({ state }) {
  const profile = getActiveProfile(state);
  let budgetFields = '';
  if (profile.role === 'student') {
    const days = Array.from({ length: 28 }, (_, i) => i + 1)
      .map((d) => `<option value="${d}"${(profile.budget.startDay || 1) === d ? ' selected' : ''}>${d}</option>`)
      .join('');
    budgetFields = `${amountField({ id: 'set-budget', name: 'budget', label: 'Monthly budget (TND)', value: profile.budget.amount })}
      <div class="field"><label for="set-startday">My month starts on day</label><select id="set-startday" name="startDay">${days}</select></div>`;
  } else if (profile.role === 'child') {
    budgetFields = `${amountField({ id: 'set-allowance', name: 'allowance', label: 'Allowance (TND)', value: profile.allowance.amount })}
      ${periodPicker('period', profile.allowance.period)}`;
  }

  const profileForm = `<section class="card" aria-labelledby="profile-title"><h2 id="profile-title">${profile.role === 'parent' ? 'Parent profile' : 'My profile'}</h2>
    <form data-form="profile" class="form" novalidate>
      ${textField({ id: 'set-name', name: 'name', label: 'Name', value: profile.name, attrs: `maxlength="${LIMITS.profileName}" autocomplete="off"` })}
      ${emojiPicker({ name: 'avatar', legend: 'Avatar', options: AVATARS, selected: profile.avatar })}
      ${budgetFields}
      ${budgetFields ? '<p class="hint">A new amount applies to the current period straight away.</p>' : ''}
      <button type="submit" class="btn btn-primary">Save changes</button>
    </form></section>`;

  let categories = '';
  if (profile.role !== 'parent') {
    const custom = profile.customCategories || [];
    const rows = custom
      .map((c) => {
        const n = countExpensesInCategory(state, profile.id, c.id);
        return `<li class="cat-row">${categoryBubble(c)}<div class="row-main"><p class="row-title">${esc(c.name)}</p><p class="row-sub">${plural(n, 'expense')}</p></div>
          <div class="row-actions"><button type="button" class="icon-btn" data-action="edit-category" data-id="${esc(c.id)}" aria-label="Edit category ${esc(c.name)}">${icon('edit')}</button>
          <button type="button" class="icon-btn" data-action="delete-category" data-id="${esc(c.id)}" aria-label="Delete category ${esc(c.name)}">${icon('trash')}</button></div></li>`;
      })
      .join('');
    const full = custom.length >= LIMITS.customCategories;
    categories = `<section class="card" aria-labelledby="cat-title"><h2 id="cat-title">Categories</h2>
      <p class="muted">Built-in: ${listCategories({ customCategories: [] }).map((c) => `${c.emoji} ${c.label}`).join(', ')}.</p>
      ${rows ? `<ul class="cat-list">${rows}</ul>` : '<p class="muted">You have no custom categories yet.</p>'}
      <button type="button" class="btn btn-secondary" data-action="open-add-category"${full ? ' disabled aria-describedby="cat-limit"' : ''}>${icon('plus')} New category</button>
      ${full ? `<p class="hint" id="cat-limit">You can have up to ${LIMITS.customCategories} custom categories.</p>` : ''}</section>`;
  }

  const familyLink =
    profile.role === 'parent' ? '<p><a href="#/family">Manage children in the Family overview →</a></p>' : '';

  return `${screenTitle('Settings')}${profileForm}${familyLink}${categories}
    <section class="card" aria-labelledby="mode-title"><h2 id="mode-title">Mode</h2>
      <p>You are using BudgetBuddy in <strong>${state.mode} mode</strong>. To switch between student and family mode, reset the app.</p></section>
    <section class="card" aria-labelledby="about-title"><h2 id="about-title">About your data</h2>
      <p>All your data stays in this browser on this device. There is no account and nothing is sent anywhere.</p></section>
    <section class="card danger-zone" aria-labelledby="reset-title"><h2 id="reset-title">Reset all data</h2>
      <p>This deletes every profile, expense, goal and badge on this device. It cannot be undone.</p>
      <button type="button" class="btn btn-danger" data-action="reset">Reset all data</button></section>`;
}

/* ------------------------------------------------------------------ */
/* Sheets (forms in a dialog)                                          */
/* ------------------------------------------------------------------ */

/**
 * Dialog header with title and close button.
 * @param {string} title
 * @returns {string}
 */
function sheetHead(title) {
  return `<div class="sheet-head"><h2 id="sheet-title">${title}</h2>
    <button type="button" class="icon-btn" data-action="close-sheet" aria-label="Close">${icon('close')}</button></div>`;
}

/**
 * Cancel + submit buttons.
 * @param {string} label
 * @returns {string}
 */
function sheetButtons(label) {
  return `<div class="btn-row sheet-buttons"><button type="button" class="btn btn-secondary" data-action="close-sheet">Cancel</button>
    <button type="submit" class="btn btn-primary">${label}</button></div>`;
}

/**
 * Category radio chips for the expense form (with "+ New" at the end).
 * @param {object} profile
 * @param {string} selected
 * @returns {string}
 */
export function renderCategoryChips(profile, selected) {
  const chips = listCategories(profile)
    .map(
      (c) => `<label class="cat-chip"><input type="radio" name="category" value="${esc(c.key)}" ${c.key === selected ? 'checked' : ''}>
        <span style="--cat:${esc(c.color)}"><span aria-hidden="true">${esc(c.emoji)}</span> ${esc(c.label)}</span></label>`,
    )
    .join('');
  const full = (profile.customCategories || []).length >= LIMITS.customCategories;
  const newChip = full
    ? `<p class="hint">You can have up to ${LIMITS.customCategories} custom categories.</p>`
    : `<button type="button" class="chip-new" data-action="toggle-inline-category" aria-expanded="false" aria-controls="inline-category">${icon('plus')} New</button>`;
  return `${chips}${newChip}`;
}

/**
 * Add / edit expense form.
 * @param {{profile: object, today: string, expense?: object|null}} data
 * @returns {string}
 */
export function renderExpenseForm({ profile, today, expense = null }) {
  const emojiOptions = CATEGORY_EMOJIS.map(
    (o, i) => `<label class="emoji-choice"><input type="radio" name="inlineEmoji" value="${esc(o)}" ${i === 0 ? 'checked' : ''}><span>${esc(o)}</span></label>`,
  ).join('');
  return `<form data-form="expense" class="form" novalidate${expense ? ` data-id="${esc(expense.id)}"` : ''}>
    ${sheetHead(expense ? 'Edit expense' : 'Add expense')}
    ${amountField({ id: 'exp-amount', label: 'Amount (TND)', value: expense ? expense.amount : null, autofocus: true })}
    <fieldset class="field"><legend>Category</legend>
      <div class="chips" id="category-chips">${renderCategoryChips(profile, expense ? expense.category : '')}</div>
      <p class="field-error" id="exp-category-error" data-error-for="category"></p>
      <div class="inline-category" id="inline-category" hidden>
        <div class="field"><label for="inline-cat-name">New category name</label>
          <input id="inline-cat-name" type="text" maxlength="${LIMITS.categoryName}" autocomplete="off" aria-describedby="inline-cat-error">
          <p class="field-error" id="inline-cat-error" data-error-for="inlineName"></p></div>
        <fieldset class="field"><legend>Icon</legend><div class="emoji-grid">${emojiOptions}</div></fieldset>
        <button type="button" class="btn btn-secondary" data-action="inline-add-category">Add category</button>
      </div>
    </fieldset>
    ${textField({ id: 'exp-note', name: 'note', label: 'Note (optional)', value: expense ? expense.note : '', hint: `Up to ${LIMITS.note} characters, for example "Lunch".`, attrs: `maxlength="${LIMITS.note}" autocomplete="off"` })}
    <div class="field"><label for="exp-date">Date</label>
      <input id="exp-date" name="date" type="date" value="${esc(expense ? expense.date : today)}" max="${esc(today)}" aria-describedby="exp-date-error" required>
      <p class="field-error" id="exp-date-error" data-error-for="date"></p></div>
    ${sheetButtons(expense ? 'Save changes' : 'Add expense')}
  </form>`;
}

/**
 * Add / edit goal form.
 * @param {{goal?: object|null}} data
 * @returns {string}
 */
export function renderGoalForm({ goal = null }) {
  return `<form data-form="goal" class="form" novalidate${goal ? ` data-id="${esc(goal.id)}"` : ''}>
    ${sheetHead(goal ? 'Edit goal' : 'New goal')}
    ${textField({ id: 'goal-name', name: 'name', label: 'What are you saving for?', value: goal ? goal.name : '', attrs: `maxlength="${LIMITS.goalName}" autocomplete="off" autofocus placeholder="New headphones"` })}
    ${amountField({ id: 'goal-target', name: 'target', label: 'Target amount (TND)', value: goal ? goal.target : null, hint: goal ? `You have saved ${formatTND(goal.saved)} so far.` : '' })}
    ${emojiPicker({ name: 'emoji', legend: 'Emoji (optional)', options: GOAL_EMOJIS, selected: goal ? goal.emoji : '', allowNone: true })}
    ${sheetButtons(goal ? 'Save changes' : 'Create goal')}
  </form>`;
}

/**
 * "Add to savings" form.
 * @param {{goal: object}} data
 * @returns {string}
 */
export function renderSaveForm({ goal }) {
  const { toGo } = goalProgress(goal);
  return `<form data-form="save" class="form" novalidate data-id="${esc(goal.id)}">
    ${sheetHead(`Add to ${goal.emoji ? `${esc(goal.emoji)} ` : ''}${esc(goal.name)}`)}
    ${amountField({ id: 'save-amount', label: 'Amount to save (TND)', hint: `${formatTND(toGo)} to go. This counts as spent in your budget.`, autofocus: true })}
    ${sheetButtons('Add to savings')}
  </form>`;
}

/**
 * Add / edit child form.
 * @param {{child?: object|null}} data
 * @returns {string}
 */
export function renderChildForm({ child = null }) {
  return `<form data-form="child" class="form" novalidate${child ? ` data-id="${esc(child.id)}"` : ''}>
    ${sheetHead(child ? `Edit ${esc(child.name)}` : 'Add a child')}
    ${childFields(child || {})}
    ${sheetButtons(child ? 'Save changes' : 'Add child')}
  </form>`;
}

/**
 * Add / rename custom category form.
 * @param {{category?: object|null}} data
 * @returns {string}
 */
export function renderCategoryForm({ category = null }) {
  return `<form data-form="category" class="form" novalidate${category ? ` data-id="${esc(category.id)}"` : ''}>
    ${sheetHead(category ? 'Edit category' : 'New category')}
    ${textField({ id: 'cat-name', name: 'name', label: 'Name', value: category ? category.name : '', hint: `Up to ${LIMITS.categoryName} characters.`, attrs: `maxlength="${LIMITS.categoryName}" autocomplete="off" autofocus` })}
    ${emojiPicker({ name: 'emoji', legend: 'Icon', options: CATEGORY_EMOJIS, selected: category ? category.emoji : CATEGORY_EMOJIS[0] })}
    ${sheetButtons(category ? 'Save changes' : 'Add category')}
  </form>`;
}

/* ------------------------------------------------------------------ */
/* Debug bar (?debug=1)                                                */
/* ------------------------------------------------------------------ */

/**
 * Debug bar to set a fake "today".
 * @param {string} today
 * @param {boolean} isFake
 * @returns {string}
 */
export function renderDebugBar(today, isFake) {
  return `<form data-form="debug" class="debug-bar" novalidate aria-label="Debug tools">
    <label for="debug-date">Debug: today is</label>
    <input id="debug-date" name="date" type="date" value="${esc(today)}">
    <button type="submit" class="btn btn-secondary">Set date</button>
    ${isFake ? '<button type="button" class="btn btn-secondary" data-action="debug-clear">Use real date</button>' : ''}
  </form>`;
}

/* ------------------------------------------------------------------ */
/* DOM helpers                                                         */
/* ------------------------------------------------------------------ */

/**
 * Show a short message in the aria-live toast region.
 * @param {string} message
 * @param {'info'|'success'|'warning'|'badge'|'error'} [type='info']
 * @param {number} [ms=4000]
 */
export function showToast(message, type = 'info', ms = 4000) {
  const region = document.getElementById('toasts');
  if (!region) return;
  // Keep at most 2 toasts on screen so they never hide the page.
  while (region.children.length >= 2) region.firstElementChild.remove();
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.textContent = message;
  region.appendChild(el);
  setTimeout(() => {
    el.classList.add('toast-out');
    setTimeout(() => el.remove(), 300);
  }, ms);
}

/**
 * Show inline errors in a form. Returns true when there was at least one error.
 * The first field with an error receives focus.
 * @param {HTMLElement} form
 * @param {Record<string, string>} errors Message per field name.
 * @returns {boolean}
 */
export function showFieldErrors(form, errors) {
  let first = null;
  form.querySelectorAll('[data-error-for]').forEach((slot) => {
    const key = slot.dataset.errorFor;
    const message = errors[key] || '';
    slot.textContent = message;
    const inputs = form.querySelectorAll(`[name="${key}"]`);
    inputs.forEach((input) => {
      if (message) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
    });
    if (message && !first) first = inputs[0] || null;
  });
  if (first) first.focus();
  return Object.values(errors).some(Boolean);
}

/**
 * Open the bottom sheet / modal with some HTML.
 * @param {string} html
 */
export function openSheet(html) {
  const dialog = /** @type {HTMLDialogElement} */ (document.getElementById('sheet'));
  dialog.querySelector('.sheet-body').innerHTML = html;
  if (!dialog.open) dialog.showModal();
  const target = dialog.querySelector('[autofocus]') || dialog.querySelector('input, select, button');
  if (target) target.focus();
}

/** Close the bottom sheet / modal. */
export function closeSheet() {
  const dialog = /** @type {HTMLDialogElement} */ (document.getElementById('sheet'));
  if (dialog.open) dialog.close();
}

/**
 * In-page confirmation dialog (never window.confirm).
 * @param {{title: string, message: string, confirmLabel?: string, danger?: boolean, requireText?: string|null}} options
 * @returns {Promise<boolean>} true when the user confirmed.
 */
export function confirmDialog({ title, message, confirmLabel = 'Delete', danger = true, requireText = null }) {
  const dialog = /** @type {HTMLDialogElement} */ (document.getElementById('confirm'));
  const typed = requireText
    ? `<div class="field"><label for="confirm-input">Type <strong>${esc(requireText)}</strong> to confirm</label>
        <input id="confirm-input" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-describedby="confirm-error">
        <p class="field-error" id="confirm-error"></p></div>`
    : '';
  dialog.innerHTML = `<form class="form dialog-body" novalidate>
    <h2 id="confirm-title">${esc(title)}</h2>
    <p>${esc(message)}</p>${typed}
    <div class="btn-row sheet-buttons"><button type="button" class="btn btn-secondary" data-confirm="cancel">Cancel</button>
    <button type="submit" class="btn ${danger ? 'btn-danger' : 'btn-primary'}">${esc(confirmLabel)}</button></div></form>`;

  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      if (dialog.open) dialog.close();
      resolve(value);
    };
    const form = dialog.querySelector('form');
    dialog.querySelector('[data-confirm="cancel"]').addEventListener('click', () => finish(false));
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (requireText) {
        const input = /** @type {HTMLInputElement} */ (dialog.querySelector('#confirm-input'));
        if (input.value.trim() !== requireText) {
          dialog.querySelector('#confirm-error').textContent = `Please type ${requireText} exactly.`;
          input.setAttribute('aria-invalid', 'true');
          input.focus();
          return;
        }
      }
      finish(true);
    });
    dialog.addEventListener('close', () => finish(false), { once: true });
    dialog.showModal();
    const focusTarget = requireText ? dialog.querySelector('#confirm-input') : dialog.querySelector('[data-confirm="cancel"]');
    focusTarget.focus();
  });
}

/** CSS-only confetti burst (under 2 seconds). Skipped when the user prefers reduced motion. */
export function launchConfetti() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const colors = ['#FF6B5B', '#1FB5A6', '#FFC145', '#6C63FF', '#4DA3FF', '#E26BD1'];
  const box = document.createElement('div');
  box.className = 'confetti';
  box.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 60; i += 1) {
    const piece = document.createElement('span');
    piece.style.setProperty('--x', `${Math.random() * 100}vw`);
    piece.style.setProperty('--drift', `${(Math.random() - 0.5) * 30}vw`);
    piece.style.setProperty('--delay', `${Math.random() * 0.25}s`);
    piece.style.setProperty('--spin', `${Math.round(Math.random() * 720 - 360)}deg`);
    piece.style.setProperty('--color', colors[i % colors.length]);
    box.appendChild(piece);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 2000);
}
