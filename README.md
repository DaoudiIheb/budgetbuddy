# BudgetBuddy

BudgetBuddy is a free web app that teaches young people how to manage money. You set a budget, record what you spend, see where your money goes in charts, save for goals and earn badges along the way. Amounts are in Tunisian dinars (TND).

## Who it is for

- **Children aged 12–16 and their parents.** The parent sets up each child's weekly or monthly allowance and can see every child's progress in the Family overview. Each child has their own dashboard.
- **First-year university students** who live away from home and manage a monthly budget on their own.

## Features

- Money left for the current week or month, with a coloured progress bar
- Add, edit and delete expenses, with friendly checks on the amount
- 8 built-in categories, plus up to 6 custom categories for each profile
- A doughnut chart (spending by category) and a line chart (spending per day)
- Up to 3 savings goals at a time, with a progress ring and confetti when you reach a goal
- 7 badges to earn, and a new money tip every day
- Family mode: 1 parent and up to 5 children, sharing one device

## Your data

All data stays in your browser (`localStorage`) on your device. There is no account, no server, no tracking and no cookies. If you clear your browser data, or use **Settings → Reset all data**, everything is deleted. There is no backup or export.

## Run it on your computer

BudgetBuddy uses JavaScript modules. Most browsers block modules when you open `index.html` straight from your disk (a `file://` address), so run it from a small local server instead:

1. Open the `BudgetBuddy` folder in **Visual Studio Code**.
2. Install the **Live Server** extension (by Ritwick Dey).
3. Right-click `index.html` and choose **Open with Live Server**.
4. The app opens at an address like `http://127.0.0.1:5500/index.html`.

Charts use Chart.js from the jsDelivr CDN, so you need an internet connection the first time. Without it, the app still works and shows a message where the charts should be.

## Testing tip: change "today"

Add `?debug=1` to the address, for example `http://127.0.0.1:5500/index.html?debug=1`. A small debug bar appears where you can set a fake "today" date. Use it to test what happens when a new week or month starts. Click **Use real date** to go back.

## Put it online with GitHub Pages

1. Create a free account on [github.com](https://github.com) if you don't have one.
2. Click **New repository**, name it `budgetbuddy`, choose **Public**, and click **Create repository**.
3. Install Git from [git-scm.com](https://git-scm.com/downloads) if it is not on your computer yet.
4. Open a terminal in the `BudgetBuddy` folder and run (replace `YOUR-NAME` with your GitHub user name):

   ```
   git init -b main
   git add .
   git commit -m "BudgetBuddy first version"
   git remote add origin https://github.com/YOUR-NAME/budgetbuddy.git
   git push -u origin main
   ```

5. On GitHub, open the repository, go to **Settings → Pages**.
6. Under **Build and deployment**, choose **Deploy from a branch**, then branch **main** and folder **/ (root)**, and click **Save**.
7. After a minute or two the site is live at `https://YOUR-NAME.github.io/budgetbuddy/`.

To publish a change later, run `git add .`, `git commit -m "Describe the change"` and `git push`.

## Project structure

```
index.html          single page; every screen is a <section>
css/styles.css      design tokens, components, responsive rules
js/app.js           start-up, hash routing (#/home, #/history...), event wiring
js/storage.js       load/save in localStorage, checks saved data
js/state.js         pure functions that change the data (no DOM)
js/money.js         millimes <-> TND parsing and formatting (no DOM)
js/badges.js        badge rules (no DOM)
js/charts.js        Chart.js setup
js/ui.js            HTML for each screen, toasts, dialogs, confetti
assets/icons/       logo (SVG)
```

Money is stored as whole numbers of millimes (1 TND = 1000 millimes) to avoid rounding errors. Built with plain HTML, CSS and JavaScript: no framework, no build step. The only library is Chart.js 4.4.1.
