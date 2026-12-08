# BudgetBuddy: Build Plan

You are an AI coding agent. Build **BudgetBuddy**, a web app that teaches money management to children aged 12–16 (with their parents) and to first-year university students. Follow this plan exactly. Where it is silent, choose the simplest option that fits the rules in section 2.

---

## 1. Product summary

| Item | Decision |
| --- | --- |
| Name | BudgetBuddy |
| Purpose | Educational expense tracker: learn to budget, track spending and save |
| Users | (a) Parents + children aged 12–16 sharing one device; (b) first-year university students living away from home |
| Language | English only |
| Currency | Tunisian dinar (TND), shown with 3 decimals, e.g. `12.500 TND` |
| Platform | Web only, works in any modern browser on phone, tablet and PC |
| Hosting | GitHub Pages (static files) |
| Data | Browser `localStorage` only. No server, no account, no backup or export |

---

## 2. Hard rules (do not break)

1. **Vanilla HTML, CSS and JavaScript only.** No React, no Vue, no TypeScript, no npm, no build step. The app must run by opening `index.html` or from GitHub Pages.
2. **One external library allowed:** Chart.js 4.x, loaded from the jsDelivr CDN with a pinned version. Nothing else.
3. **No backend, no login, no cookies, no analytics, no tracking.** All data stays in `localStorage`.
4. **No PIN or password anywhere.** Parent mode is not locked; profiles are switched freely.
5. **No backup, export or import features.** Do not add them.
6. **Mobile first.** Everything must work at 360 px wide, then scale up to desktop.
7. **Money is stored as integers in millimes** (1 TND = 1000 millimes) to avoid floating-point errors. Convert only for display.
8. Use ES modules (`<script type="module">`). This works on GitHub Pages. Note in the README that opening `index.html` directly from disk may block modules in some browsers, and that it should be tested with VS Code Live Server.

---

## 3. File structure

```
budgetbuddy/
├── index.html          # single page, all screens as <section> elements
├── css/
│   └── styles.css      # design tokens + components + responsive rules
├── js/
│   ├── app.js          # entry point: init, routing between screens, event wiring
│   ├── storage.js      # load/save state from localStorage, schema version, defaults
│   ├── state.js        # pure functions that change state (add expense, add goal...)
│   ├── money.js        # millimes <-> TND parsing and formatting
│   ├── badges.js       # badge rules and checking
│   ├── charts.js       # Chart.js setup (pie + line)
│   └── ui.js           # rendering functions for each screen
├── assets/
│   └── icons/          # inline SVG icons (no icon font)
└── README.md           # what it is, how to run locally, how to deploy
```

Keep business logic (`state.js`, `money.js`, `badges.js`) free of DOM code so it is easy to test.

---

## 4. Data model (localStorage)

Use one key: `budgetbuddy.v1`. Store one JSON object:

```json
{
  "schemaVersion": 1,
  "mode": "student",
  "activeProfileId": "p1",
  "profiles": [
    {
      "id": "p1",
      "name": "Sami",
      "role": "student",
      "avatar": "🦊",
      "budget": { "amount": 300000, "period": "monthly", "startDay": 1 },
      "allowance": null,
      "customCategories": [
        { "id": "c1", "name": "Books", "emoji": "📚", "color": "#5BBF6A" }
      ],
      "createdAt": "2026-12-07T10:00:00Z"
    }
  ],
  "expenses": [
    { "id": "e1", "profileId": "p1", "amount": 12500, "category": "food",
      "note": "Lunch", "date": "2026-12-07", "createdAt": "2026-12-07T12:30:00Z" },
    { "id": "e2", "profileId": "p1", "amount": 15000, "category": "savings", "goalId": "g1",
      "note": "", "date": "2026-12-05", "createdAt": "2026-12-05T18:00:00Z" }
  ],
  "goals": [
    { "id": "g1", "profileId": "p1", "name": "New headphones", "emoji": "🎧", "target": 80000,
      "saved": 15000, "createdAt": "2026-12-01T09:00:00Z", "completedAt": null }
  ],
  "badges": [
    { "profileId": "p1", "badgeId": "first-expense", "earnedAt": "2026-12-07T12:30:00Z" }
  ]
}
```

Rules:
- `mode` is `"student"` (one profile) or `"family"` (one parent + 1 to 5 children). A family has **at most 5 children**.
- `role` is `"student"`, `"parent"` or `"child"`.
- The parent profile only manages the children: its `budget` and `allowance` are `null`, and it never has expenses, goals or badges.
- `allowance` (children only): `{ "amount": 20000, "period": "weekly" }`. For a child, the budget for each period equals the allowance.
- **Categories:** the 8 built-in categories are a constant in `state.js`: `food`, `transport`, `school`, `fun`, `clothes`, `phone`, `gifts`, `other`. `savings` is a system category used only by "Add to savings" (never shown as a chip). Each profile can also have up to 6 `customCategories` (see 5.4). An expense's `category` is a built-in key or a custom category `id`.
- Expenses with category `savings` carry the `goalId` of the goal they were saved into. `emoji` on a goal is optional.
- Amounts are integers in millimes. Dates are ISO strings.
- IDs: use `crypto.randomUUID()`.
- If the stored JSON is missing or invalid, start the onboarding screen. Never crash.
- If `localStorage` is full or unavailable, show a friendly error banner.

---

## 5. Features and acceptance criteria

### 5.1 Onboarding (first launch)
- Screen 1: "Who will use BudgetBuddy?" with two big cards: **"I'm a student"** and **"We're a family"**.
- **Student:** ask for a name, an avatar (pick from 8 emoji) and a monthly budget in TND.
- **Family:** ask for the parent's name and avatar (no budget), then add 1 to 5 children (name, avatar, allowance amount, weekly or monthly).
- At most 3 short steps. Show a progress indicator.
- ✅ Done when a new user reaches the dashboard in under 1 minute.

### 5.2 Profiles (family mode)
- A profile switcher in the header shows avatars; tapping one switches the active profile.
- Parent view: one card per child showing the allowance, amount spent this period, amount left, and the active goal.
- The parent **only manages** the children: no budget, expenses, goals or badges of their own. The parent's home screen is the Family overview, and the parent's tabs are **Family** and **Settings**.
- The parent can add, edit or remove a child and change the allowance (no lock, by design). Once there are 5 children, "Add child" is disabled with the hint "A family can have up to 5 children."
- Expenses are only ever added on the active profile. To help a child, the parent switches to the child's profile. There is no "add expense for a child" button in the parent view.
- Child view: the child sees only their own dashboard.
- ✅ Switching profiles never mixes data between profiles.

### 5.3 Budget and money left
- Each profile has a budget for the current period (student: monthly; child: allowance period).
- Dashboard hero card: **money left** in big numbers, plus spent / budget and a progress bar.
- Progress bar colour: teal below 75% spent, yellow from 75% to 100%, coral above 100%.
- Periods reset automatically by date: a new month starts on `startDay`, a new week starts on Monday. Old expenses stay in the history.
- Changing the budget or allowance in the middle of a period applies **immediately** to the current period, and money left is recalculated at once.
- ✅ Adding a 12.500 TND expense to a 300.000 TND budget shows 287.500 TND left immediately.

### 5.4 Expenses
- A large "+ Add expense" button opens a bottom sheet (mobile) or a modal (desktop).
- Fields: amount (required), category (required, shown as icon chips), note (optional, max 60 characters), date (defaults to today).
- **Validation**, shown inline in plain friendly English:
  - empty amount → "Please enter an amount."
  - zero or negative → "The amount must be more than 0."
  - more than 3 decimals or not a number → "Please enter a valid amount, like 12.500."
  - more than 10 000 TND → "That's a very big amount. Please check it."
- If the expense makes the period go over budget, still save it, but show a warning: "You are now X TND over your budget."
- History list: grouped by day, newest first, with category icon, note and amount.
- Edit and delete each expense. Delete asks for confirmation with a custom in-page dialog (never `alert()` or `confirm()`).
- Filter the history by category and sort by date or amount.
- ✅ Data is still there after a page refresh and after closing and reopening the browser.

#### Custom categories
- Each student or child profile can add up to **6 custom categories**, on top of the 8 built-in ones. Custom categories belong to one profile and are not shared.
- Fields: name (required, at most 15 characters, unique within the profile, case-insensitive), emoji (pick from a small emoji grid). The colour is assigned automatically: the first unused colour from the extra palette in section 6.
- Custom categories can be renamed (name and emoji) and deleted. Built-in categories cannot be edited or deleted.
- Deleting a custom category moves all of its expenses to `other`. The confirmation dialog says: "Its X expenses will move to 'Other'."
- Managed from Settings → Categories, and from a "+ New" chip at the end of the category chips in the add-expense sheet.
- When 6 custom categories exist, "+ New" is disabled with the hint "You can have up to 6 custom categories."

### 5.5 Charts (Chart.js)
- **Pie (doughnut) chart:** spending by category for the current period, with a legend and amounts in the tooltip.
- **Line chart:** spending per day for the current period, with a dashed line showing the "ideal" even spending.
- Charts animate on load (Chart.js default animation is fine).
- Use the palette from section 6. Each category always has the same colour.
- If there are no expenses yet, show a friendly empty state instead of an empty chart.
- ✅ Charts update immediately after adding, editing or deleting an expense.

### 5.6 Savings goals
- Each profile can have up to 3 active goals: name, target amount, optional emoji.
- "Add to savings" moves an amount into a goal. The amount counts as spent in the current budget (category `savings`, shown separately in charts).
- The goal card shows a progress ring with % and "X TND to go".
- When a goal is reached: confetti animation (CSS only, under 2 seconds), mark it completed and keep it in a "Completed goals" list.
- **Edit a goal:** change its name, target and emoji. If the new target is less than or equal to the amount saved, the goal completes right away (confetti and badge check).
- **Delete a goal:** custom confirmation dialog that says "The X TND you saved stays counted as spent." The goal is removed, but its `savings` expenses stay in the history (shown as "Savings: deleted goal") and money left does not change.
- There is no withdrawal: money cannot be taken back out of a goal.
- ✅ A goal of 80.000 TND with 20.000 TND saved shows 25%.

### 5.7 Badges (gamification)
Check badges after every change. Show a small toast when a badge is earned. Show all badges on a "My badges" screen, with locked ones greyed out and a hint for each.

| Badge ID | Name | Rule |
| --- | --- | --- |
| `first-expense` | First Step | Record the first expense |
| `streak-7` | Week Tracker | Record at least one expense on 7 different days in a row |
| `under-budget` | Budget Boss | Finish a full period without going over budget |
| `first-goal` | Dreamer | Create the first savings goal |
| `goal-reached` | Goal Getter | Complete a savings goal |
| `saver-20` | Super Saver | Put at least 20% of a period's budget into savings |
| `categories-5` | Organised | Use 5 different categories |

- Badges apply only to student and child profiles (never to the parent).
- `categories-5` counts built-in and custom categories (not `savings`).
- ✅ Each badge is earned once per profile and never earned twice.

### 5.8 Learning tips
- Show one short money tip on the dashboard, changing each day (rotate through a list of 20 tips in `js/ui.js`).
- Tips are written for young people, one sentence each, e.g. "Wait 24 hours before buying something you didn't plan."

### 5.9 Settings
- Edit the profile name, avatar and budget or allowance.
- **Categories** section (student and child profiles): list of custom categories with add, rename and delete (see 5.4).
- Switch between student and family mode only by resetting.
- "Reset all data" button with a confirmation dialog that asks the user to type `RESET`.

---

## 6. Design system (same style as the presentation)

| Token | Value | Use |
| --- | --- | --- |
| `--navy` | `#1D2349` | Main text, header, dark backgrounds |
| `--coral` | `#FF6B5B` | Primary buttons, over-budget state |
| `--teal` | `#1FB5A6` | Success, progress below 75%, savings |
| `--sun` | `#FFC145` | Warnings, badges, highlights |
| `--violet` | `#6C63FF` | Goals, secondary accents |
| `--grey` | `#8A90A8` | Secondary text |
| `--light` | `#F2F4FA` | Card backgrounds |
| `--white` | `#FFFFFF` | Page background |

- Font: system font stack (`system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`). No web font download.
- Rounded cards (12–16 px radius), soft shadows, generous spacing, large tap targets (at least 44 × 44 px).
- Category colours: food = coral, transport = teal, school = violet, fun = sun, clothes = `#FF9F80`, phone = `#4DA3FF`, gifts = `#E26BD1`, other = grey, savings = navy.
- Extra palette for custom categories, assigned in this order: `#5BBF6A` (green), `#A0522D` (brown), `#B39DDB` (lavender), `#00838F` (dark cyan), `#C2185B` (raspberry), `#F57C00` (orange). Use these colours for chart segments, dots and chip backgrounds only; category text stays navy so it meets contrast rules.
- **Light theme only.** No dark mode.
- Friendly, encouraging tone. Never shame the user for overspending.
- Dark text on light backgrounds; check that all text meets WCAG AA contrast.

---

## 7. Screens

1. **Onboarding** (section 5.1)
2. **Dashboard:** header with profile switcher → money-left card → "+ Add expense" button → today's tip → mini doughnut chart → active goal card → last 5 expenses
3. **History:** filter chips, sort menu, grouped list, edit and delete
4. **Charts:** doughnut + line chart for the current period, with a period selector (this period / previous period)
5. **Goals:** active goals, add goal, add to savings, completed goals
6. **Badges:** grid of earned and locked badges
7. **Family overview** (parent only, and the parent's home screen): one card per child, add/edit/remove child
8. **Settings:** profile, budget or allowance, Categories, reset

Navigation: a bottom tab bar on mobile (Home, History, Goals, Badges, Settings for students and children; Family, Settings for the parent) and a left sidebar on screens wider than 900 px. Use hash routing (`#/home`, `#/history`...), so the browser back button works.

---

## 8. Quality requirements

- **Accessibility:** semantic HTML, labels on every input, visible focus styles, `aria-live` region for toasts and errors, everything usable with a keyboard.
- **Performance:** Lighthouse score of at least 90 for Performance, Accessibility and Best Practices on mobile.
- **No console errors** in Chrome, Firefox and Safari.
- **Code:** small functions, JSDoc comments on public functions, no global variables except the app namespace.

---

## 9. Test checklist (run all before finishing)

| ID | Test | Expected result |
| --- | --- | --- |
| T01 | First launch, student path | Dashboard shows the chosen budget |
| T02 | First launch, family path with 2 children | Parent overview shows 2 child cards |
| T03 | Add expense 12.500 TND to a 300.000 budget | Money left = 287.500 TND |
| T04 | Empty amount | Error "Please enter an amount." and nothing saved |
| T05 | Negative amount (-5) | Error message and nothing saved |
| T06 | Amount 12.3456 | Error about valid amount |
| T07 | Expense larger than the remaining budget | Saved, with an over-budget warning, coral progress bar |
| T08 | Edit an expense | History, money left and charts update |
| T09 | Delete with cancel, then confirm | Cancel keeps it; confirm removes it |
| T10 | Refresh the page and reopen the browser | All data is still there |
| T11 | Switch between two child profiles | Each sees only their own data |
| T12 | Create goal 80.000, save 20.000 | Progress shows 25% |
| T13 | Complete a goal | Confetti, goal moves to Completed, Goal Getter badge |
| T14 | Earn First Step badge | Toast appears once, badge unlocked |
| T15 | Period rollover (change system date or mock date) | New period starts at 0 spent; old expenses stay in history |
| T16 | 360 px wide screen | No horizontal scrolling; all buttons usable |
| T17 | Keyboard only | Every action can be done without a mouse |
| T18 | Reset all data | Back to onboarding after typing RESET |
| T19 | Corrupted localStorage value | App starts onboarding without crashing |
| T20 | Create, rename, then delete a custom category that has expenses | Name updates everywhere; after delete its expenses show as "Other" |
| T21 | Edit a goal's target to below the amount saved | Goal completes, confetti, Goal Getter badge |
| T22 | Delete a goal that has savings | Money left unchanged; savings stay in history as "deleted goal" |
| T23 | Try to add a 6th child | Blocked, with the "up to 5 children" hint |
| T24 | Change the budget in the middle of a period | Money left updates immediately |

Add a hidden `?debug=1` mode that lets the tester set a fake "today" date, so T15 can be tested.

---

## 10. Build order (milestones)

1. **Skeleton:** file structure, design tokens, layout, hash routing, bottom tab bar.
2. **Storage + money:** `storage.js`, `money.js` with parsing and formatting, default state.
3. **Onboarding + profiles:** student and family paths, profile switcher.
4. **Budget + expenses:** add, edit, delete, validation, history, period logic.
5. **Charts:** doughnut and line chart with empty states.
6. **Goals:** create, save, complete, confetti.
7. **Badges + tips.**
8. **Settings + reset.**
9. **Polish:** accessibility, responsive checks, Lighthouse.
10. **Testing:** run every item in section 9 and fix failures.
11. **Prepare deploy:** run `git init`, make a first commit on `main`, and write the deploy steps in the README. **Do not push.** The user creates the GitHub repo, pushes, and enables GitHub Pages (Settings → Pages → Deploy from branch `main`, folder `/root`).

After each milestone, make sure the app still runs with no console errors before moving on.

---

## 11. Out of scope (do not build)

Login or accounts, PIN or password, cloud sync, backup/export/import, multiple languages, multiple currencies, bank connections, notifications, a native mobile app, a backend or database, dark mode, withdrawing money from a goal, a parent budget or parent expenses, a parent adding expenses for a child, family-wide shared categories.

---

## 12. Definition of done

- All features in section 5 work and meet their acceptance criteria.
- All tests in section 9 pass.
- The app works on a phone-sized and a desktop-sized screen when served locally (VS Code Live Server).
- The project is a git repository with a first commit on `main`, ready for the user to push.
- `README.md` explains what BudgetBuddy is, who it is for, how to run it locally (VS Code Live Server), and step by step how to push to GitHub and enable GitHub Pages.
- Final message from the agent: a list of the tests that passed (T01–T24) and any known limitations.
