# Chess Review Dashboard Handoff

## Project Goal

Build a Chess.com analysis dashboard that starts as a stats and review app and evolves into a more interactive coaching tool.

The long-term goal is:

- enter a Chess.com username
- fetch public game/archive/profile data
- show meaningful dashboards and trends
- review recent lost games
- identify the exact move where the player made a mistake
- show the better move and explain why it was better

This project is currently being developed in Codex on a dedicated feature branch.

## Current Git Context

- Current branch: `feature/chess-review-dashboard`
- Original base branch: `main`

## Current App Architecture

The app is no longer purely static.

Current structure:

- `index.html`: frontend markup
- `styles.css`: frontend styling
- `app.js`: frontend data fetching, rendering, filtering, charting, and loss-review UI
- `server.js`: lightweight Node backend
- `package.json`: minimal Node project config

### Why backend was added

Originally the app was static and could be hosted on GitHub Pages.

A backend was introduced because the long-term feature set needs game review and likely engine analysis. The backend currently:

- serves the frontend files
- proxies Chess.com public API requests
- provides a place to add engine analysis endpoints later

## How To Run Locally

From the project folder:

```bash
cd /Users/balamurugan/Documents/Codex/2026-04-23-hey
node server.js
```

Or:

```bash
cd /Users/balamurugan/Documents/Codex/2026-04-23-hey
npm start
```

Then open:

```text
http://127.0.0.1:3000
```

Useful health check:

```text
http://127.0.0.1:3000/api/health
```

## Backend Endpoints Right Now

Implemented:

- `GET /api/health`
- `GET /api/player/:username`
- `GET /api/player/:username/games/archives`
- `GET /api/archive?url=...`

Placeholder:

- `GET /api/analyze-game`

Note:

`/api/analyze-game` is not implemented yet. It currently returns a placeholder response and is intended to become the Stockfish analysis endpoint.

## Major Features Already Built

### 1. Username dashboard

The user can enter any Chess.com username and load public archive data.

Current behavior:

- the app is now intended to work in a recent-games-first mode
- it should load only the most recent `20` games instead of processing the player’s full archive
- this change was made to keep the app responsive and focus the product on review rather than bulk historical analytics

### 2. Profile/avatar in hero section

When a username is loaded:

- the player avatar is shown if Chess.com provides one
- otherwise a fallback placeholder avatar is shown

### 3. Filters

Implemented filters:

- quick date presets:
  - all time
  - this week
  - last 30 days
  - custom
- custom start date
- custom end date
- time class filter:
  - bullet
  - blitz
  - rapid
  - daily
  - etc. depending on returned data

### 4. Overview donut charts

Top summary was changed from boring cards to chart-first visualization.

Implemented donut charts for:

- total
- white
- black

Each chart distinguishes:

- wins
- losses
- draws

Each includes percentages.

Hover tooltips were added for donut charts.

### 5. Summary cards

There are still summary cards for:

- wins
- losses
- draws
- best day

Enhancements already done:

- wins card includes breakdown by win reasons
- losses card includes breakdown by loss reasons
- best day includes win percentage

### 6. Rating chart

A rating trend chart exists and supports:

- all games
- white only
- black only

Hover tooltips were added to rating points.

### 7. Finish reasons

Shows overall finish reason counts such as:

- checkmate
- resignation
- timeout
- etc.

### 8. Heatmap

Shows:

- weekday activity
- hour-of-day activity

### 9. Daily breakdown table

The daily performance section was removed and replaced by relying on the table.

The daily table supports:

- one row per day played
- sorting by column
- time class columns
- wins/losses/draws breakdown

Loss counting bug was fixed earlier.

The bug was caused by bad aggregation logic producing `losss`.

### 10. Recent games section

Recent games show:

- result pill
- finish reason
- opponent
- time class / time control
- opening name
- date

Win/loss cards have color differentiation.

### 11. Openings section

Openings are shown separately for:

- as white
- as black

Improvements already made:

- opening name is primary label
- ECO code is shown as metadata instead of being the main thing
- the best opening in each side column is highlighted in green based on win rate

### 12. Hero copy improvement

The hero heading was changed from a generic phrase to:

- `Balamurugan's Chess.com Analyzer`

The old line became descriptive body copy.

### 13. Recent loss review UI

A new visible section was added:

- `Loss Review`

It currently supports:

- showing recent lost games
- selecting one loss
- showing game metadata
- showing opening / ECO / color / move count
- showing a move list parsed from PGN
- showing a Chess.com link for the selected game
- reserving a visible engine-analysis slot for future use

This is currently the main foundation for the future blunder-review feature.

## Important Current Limitation

The app does **not yet** do actual engine analysis.

That means:

- it does not yet know the exact blunder move
- it does not yet show best alternative move
- it does not yet explain why a move was wrong
- it does not yet compute eval swings

The current loss review section is only the UI/data foundation for that.

## Data Handling Notes

The app currently uses Chess.com public API data only.

It reads:

- player profile
- archive list
- monthly games
- PGN headers
- PGN move text

PGN parsing currently extracts:

- headers
- raw move list

This is enough for display/review scaffolding, but not yet enough for real mistake diagnosis.

## Suggested Next Step

The next meaningful implementation step is:

### Add real engine analysis for one selected lost game

Recommended approach:

1. backend endpoint accepts PGN
2. backend runs Stockfish
3. analyze move-by-move
4. identify mistakes/blunders/inaccuracies
5. return:
   - move number
   - played move
   - better move
   - evaluation change
   - short explanation
6. render those inside the existing `Loss Review` panel

## Recommended Technical Direction

### Preferred approach

Use backend + Stockfish instead of trying to do everything in frontend only.

Reason:

- easier to manage analysis
- easier to cache results
- easier to evolve into richer explanations
- more suitable for CPU-heavy evaluation

### Hosting direction later

Because backend is now part of the design, GitHub Pages is no longer the right long-term host.

Possible future platforms:

- Railway
- Render
- Fly.io
- maybe Vercel for lighter backend usage, but heavier engine work may be less ideal there

For now, local-first development is the intended mode.

## Key Files To Read First In A New Chat

If a new AI session starts, it should read these first:

1. `AI_HANDOFF.md`
2. `server.js`
3. `app.js`
4. `index.html`
5. `styles.css`

## What A New AI Should Know Immediately

- The project is already beyond a simple static dashboard.
- There is now a backend scaffold.
- The next major milestone is real game mistake analysis.
- The loss review UI already exists and should be extended, not redesigned from scratch.
- Preserve the existing dashboard features while adding analysis capability.

## Working Principle For Future Updates

This file should be updated whenever one of these happens:

- a new major feature is added
- architecture changes
- deployment strategy changes
- new commands/workflows are introduced
- the next recommended milestone changes

## Good Prompt For A New Chat

If continuing in a new chat, a good prompt is:

```text
Read AI_HANDOFF.md first, then inspect server.js and app.js. Continue building the Chess.com review dashboard on branch feature/chess-review-dashboard. The next goal is to implement real engine-backed mistake analysis inside the existing Loss Review panel.
```
