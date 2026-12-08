/**
 * @module badges
 * Badge rules. Badges belong to student and child profiles only, and each one is earned once.
 * This module has no DOM code.
 */

import {
  SAVINGS_CATEGORY,
  addDays,
  getBudgetConfig,
  getPeriod,
  profileCreatedDate,
  summarizePeriod,
} from './state.js';

/** All badges, in display order. */
export const BADGES = Object.freeze([
  { id: 'first-expense', name: 'First Step', emoji: '👣', hint: 'Record your first expense.' },
  { id: 'streak-7', name: 'Week Tracker', emoji: '📅', hint: 'Record at least one expense on 7 days in a row.' },
  { id: 'under-budget', name: 'Budget Boss', emoji: '👑', hint: 'Finish a full period without going over your budget.' },
  { id: 'first-goal', name: 'Dreamer', emoji: '💭', hint: 'Create your first savings goal.' },
  { id: 'goal-reached', name: 'Goal Getter', emoji: '🏆', hint: 'Complete a savings goal.' },
  { id: 'saver-20', name: 'Super Saver', emoji: '🐷', hint: "Put at least 20% of one period's budget into savings." },
  { id: 'categories-5', name: 'Organised', emoji: '🗂️', hint: 'Use 5 different categories.' },
]);

/** How many past periods are checked at most (keeps the check fast). */
const MAX_PERIODS_BACK = 120;

/**
 * Find a badge definition.
 * @param {string} id
 * @returns {object|undefined}
 */
export function getBadge(id) {
  return BADGES.find((b) => b.id === id);
}

/**
 * The badge record a profile earned, if any.
 * @param {object} state
 * @param {string} profileId
 * @param {string} badgeId
 * @returns {object|undefined}
 */
export function findEarned(state, profileId, badgeId) {
  return state.badges.find((b) => b.profileId === profileId && b.badgeId === badgeId);
}

/**
 * True when the dates contain `length` days in a row.
 * @param {string[]} dates "YYYY-MM-DD" strings, any order, duplicates allowed.
 * @param {number} length
 * @returns {boolean}
 */
export function hasStreak(dates, length) {
  const unique = [...new Set(dates)].sort();
  let run = 0;
  let previous = null;
  for (const d of unique) {
    run = previous && addDays(previous, 1) === d ? run + 1 : 1;
    if (run >= length) return true;
    previous = d;
  }
  return false;
}

/**
 * The ids of every badge whose rule a profile meets today.
 * @param {object} state
 * @param {object} profile
 * @param {string} today "YYYY-MM-DD"
 * @returns {Set<string>}
 */
export function evaluateBadges(state, profile, today) {
  const met = new Set();
  const mine = state.expenses.filter((e) => e.profileId === profile.id);
  const spending = mine.filter((e) => e.category !== SAVINGS_CATEGORY.key);

  if (spending.length > 0) met.add('first-expense');
  if (hasStreak(spending.map((e) => e.date), 7)) met.add('streak-7');
  if (new Set(spending.map((e) => e.category)).size >= 5) met.add('categories-5');

  const goals = state.goals.filter((g) => g.profileId === profile.id);
  if (goals.length > 0) met.add('first-goal');
  if (goals.some((g) => g.completedAt)) met.add('goal-reached');

  const config = getBudgetConfig(profile);
  if (!config) return met;
  const created = profileCreatedDate(profile);
  for (let offset = 0; offset > -MAX_PERIODS_BACK; offset -= 1) {
    const period = getPeriod(config, today, offset);
    if (period.end < created) break;
    const s = summarizePeriod(state, profile, period);
    if (s.savings > 0 && s.savings * 5 >= s.budget) met.add('saver-20');
    // A "full" period is one that has ended and that started after the profile was created.
    if (offset < 0 && period.start >= created && s.spent <= s.budget) met.add('under-budget');
  }
  return met;
}

/**
 * Check every student/child profile and record new badges.
 * @param {object} state
 * @param {string} today "YYYY-MM-DD"
 * @param {string} nowIso Timestamp saved as earnedAt.
 * @returns {{state: object, earned: {profileId: string, profileName: string, badge: object}[]}}
 */
export function checkBadges(state, today, nowIso) {
  const earned = [];
  for (const profile of state.profiles) {
    if (profile.role === 'parent') continue;
    const met = evaluateBadges(state, profile, today);
    for (const badge of BADGES) {
      if (met.has(badge.id) && !findEarned(state, profile.id, badge.id)) {
        earned.push({ profileId: profile.id, profileName: profile.name, badge });
      }
    }
  }
  if (earned.length === 0) return { state, earned };
  const badges = [
    ...state.badges,
    ...earned.map((e) => ({ profileId: e.profileId, badgeId: e.badge.id, earnedAt: nowIso })),
  ];
  return { state: { ...state, badges }, earned };
}
