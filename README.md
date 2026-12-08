# TradeVault — Professional Trading Journal

A modern, professional trading journal web application designed for serious traders.
Track performance, analyze psychology, and improve consistently.

## Features

- **Landing Page** — Premium dark design with animated lighting and smooth scroll reveals
- **Dashboard** — Greeting header, today's P&L, current balance, streaks, monthly performance navigator, recent trades, and Smart Insights generated from your real data
- **Trade Journal** — Full trade logging with entry/exit, R multiples, strategies, sessions, emotions, discipline ratings, notes, and chart screenshots
- **Trade History** — Search, filters (asset/strategy/result/direction), pagination, CSV import & export
- **Reviews** — Daily, weekly, and monthly trading reviews
- **Strategy Analytics** — Win rate, P&L, avg R, profit factor, best/worst trade per strategy with comparison table
- **Psychology** — Discipline bands, emotion analysis, and mindset insights connected to real performance
- **Calculators** — Position size, risk/reward, and risk calculators
- **Goals** — Visual progress tracking
- **Data Safety** — Multi-user cloud storage powered by Supabase Row-Level Security with local fallback, JSON backup & restore included.

## Technology

- Pure HTML / CSS / JavaScript front-end served via Express (`server.js`)
- Supabase Auth & PostgreSQL (with local-storage session fallback)
- Chart.js for performance and equity visualizations
- Service Worker & Web App Manifest for PWA support

## Getting Started

1. Install dependencies: `npm install`
2. Run locally: `npm start`
3. Open `http://localhost:3000` in your browser

## Your Data

- Account data is scoped per authenticated user via Supabase Row-Level Security.
- Use **Settings → Export All Data** for a full JSON backup.
- Use **Trades → Export CSV** to open your trades in Excel/Sheets.
- Use **Trades → Import CSV** to bring trades from a broker or another journal.
  (Recognized columns: date, symbol, direction/side, entry, exit, stop loss, size, P&L, R, strategy, session, notes…)
