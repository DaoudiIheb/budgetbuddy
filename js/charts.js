/**
 * @module charts
 * Chart.js setup: a doughnut chart (spending by category) and a line chart (spending per day).
 * Chart.js is loaded from jsDelivr as a global `Chart` (see index.html).
 */

import { formatTND } from './money.js';
import { getCategoryInfo, parseIsoDate, periodDays } from './state.js';

const NAVY = '#1D2349';
const GREY_TEXT = '#5D6380';

/** Live chart instances, by canvas id, so they can be destroyed before a re-render. */
const instances = new Map();

let defaultsSet = false;

/**
 * True when Chart.js loaded (it can fail offline).
 * @returns {boolean}
 */
export function chartsAvailable() {
  return typeof globalThis.Chart === 'function';
}

/** Apply BudgetBuddy fonts and colours to every chart (once). */
function applyDefaults() {
  if (defaultsSet || !chartsAvailable()) return;
  const { Chart } = globalThis;
  Chart.defaults.font.family = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  Chart.defaults.color = NAVY;
  defaultsSet = true;
}

/**
 * Chart.js animation option: off when the user prefers reduced motion.
 * @returns {object}
 */
function motionOptions() {
  const reduce = globalThis.matchMedia && globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return reduce ? { animation: false } : {};
}

/** Destroy every chart (call before re-rendering a screen). */
export function destroyAllCharts() {
  instances.forEach((chart) => chart.destroy());
  instances.clear();
}

/**
 * Doughnut slices for a period summary, biggest first. Savings is its own slice (navy).
 * @param {{byCategory: Map<string, number>}} summary
 * @param {object} profile
 * @returns {{key: string, label: string, color: string, value: number}[]}
 */
export function buildCategorySlices(summary, profile) {
  return [...summary.byCategory.entries()]
    .map(([key, value]) => {
      const c = getCategoryInfo(profile, key);
      return { key, label: c.label, color: c.color, value };
    })
    .sort((a, b) => b.value - a.value);
}

/**
 * Daily totals for the line chart. Future days are null so the line stops at today.
 * The "ideal" line is the budget spread evenly over every day of the period.
 * @param {{expenses: object[], budget: number}} summary
 * @param {{start: string, end: string}} period
 * @param {string} today
 * @returns {{labels: string[], values: (number|null)[], ideal: number[]}}
 */
export function buildDailySeries(summary, period, today) {
  const days = periodDays(period);
  const perDay = new Map();
  for (const e of summary.expenses) perDay.set(e.date, (perDay.get(e.date) || 0) + e.amount);
  const idealPerDay = Math.round(summary.budget / days.length);
  return {
    labels: days.map((d) => parseIsoDate(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })),
    values: days.map((d) => (d <= today ? perDay.get(d) || 0 : null)),
    ideal: days.map(() => idealPerDay),
  };
}

/**
 * One-sentence text version of the slices, for screen readers.
 * @param {{label: string, value: number}[]} slices
 * @returns {string}
 */
export function describeSlices(slices) {
  if (!slices.length) return 'No spending yet.';
  return `Spending by category: ${slices.map((s) => `${s.label} ${formatTND(s.value)}`).join(', ')}.`;
}

/**
 * Draw the doughnut chart.
 * @param {HTMLCanvasElement} canvas
 * @param {{label: string, color: string, value: number}[]} slices
 * @param {{compact?: boolean}} [options]
 * @returns {object|null} The Chart instance, or null when Chart.js is missing.
 */
export function drawDoughnut(canvas, slices, { compact = false } = {}) {
  if (!canvas || !chartsAvailable()) return null;
  applyDefaults();
  const chart = new globalThis.Chart(canvas, {
    type: 'doughnut',
    data: {
      labels: slices.map((s) => s.label),
      datasets: [
        {
          data: slices.map((s) => s.value),
          backgroundColor: slices.map((s) => s.color),
          borderColor: '#FFFFFF',
          borderWidth: 2,
          hoverOffset: 6,
        },
      ],
    },
    options: {
      ...motionOptions(),
      responsive: true,
      maintainAspectRatio: false,
      cutout: '62%',
      plugins: {
        legend: {
          // The full Charts screen shows its own legend list with amounts under the chart.
          display: compact,
          position: 'right',
          labels: { color: NAVY, boxWidth: 12, padding: compact ? 8 : 14, font: { size: compact ? 12 : 13 } },
        },
        tooltip: { callbacks: { label: (ctx) => ` ${ctx.label}: ${formatTND(ctx.parsed)}` } },
      },
    },
  });
  instances.set(canvas.id, chart);
  return chart;
}

/**
 * Draw the line chart: spending per day, with a dashed "even spending" line.
 * @param {HTMLCanvasElement} canvas
 * @param {{labels: string[], values: (number|null)[], ideal: number[]}} series
 * @returns {object|null}
 */
export function drawLine(canvas, series) {
  if (!canvas || !chartsAvailable()) return null;
  applyDefaults();
  const chart = new globalThis.Chart(canvas, {
    type: 'line',
    data: {
      labels: series.labels,
      datasets: [
        {
          label: 'Spent that day',
          data: series.values,
          borderColor: '#1FB5A6',
          backgroundColor: 'rgba(31, 181, 166, 0.15)',
          fill: true,
          tension: 0.3,
          pointRadius: 3,
          pointBackgroundColor: '#1FB5A6',
        },
        {
          label: 'Even spending',
          data: series.ideal,
          borderColor: '#8A90A8',
          borderDash: [6, 6],
          borderWidth: 2,
          pointRadius: 0,
          fill: false,
        },
      ],
    },
    options: {
      ...motionOptions(),
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      scales: {
        y: {
          beginAtZero: true,
          ticks: { color: GREY_TEXT, callback: (v) => `${Number(v) / 1000}` },
          title: { display: true, text: 'TND', color: GREY_TEXT },
        },
        x: {
          grid: { display: false },
          ticks: { color: GREY_TEXT, maxRotation: 0, autoSkip: true, maxTicksLimit: 7 },
        },
      },
      plugins: {
        legend: { position: 'bottom', labels: { color: NAVY, boxWidth: 12 } },
        tooltip: {
          callbacks: {
            label: (ctx) => (ctx.parsed.y === null ? '' : ` ${ctx.dataset.label}: ${formatTND(ctx.parsed.y)}`),
          },
        },
      },
    },
  });
  instances.set(canvas.id, chart);
  return chart;
}
