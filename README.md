# Daily Orbit 🛰️ — a new star system every day

**Entry for [Reddit's Game of the Day Hackathon](https://redditgameofday2026.devpost.com/)** (Nov 11 – Dec 8, 2026).

Every day at midnight UTC, a brand-new star system appears: 2–4 planets, a
glowing warp gate, and one small probe sitting on a launch pad. Drag to aim,
pick your power, and launch. The planets pull your probe off course — use
their gravity to bend around them and thread the gate. You get **3 launches
a day**. Solve it to keep your streak alive.

## How to play

1. **Aim** — drag from the launch pad on the star chart, use the sliders, or
   use arrow keys (← → angle, ↑ ↓ power, Space to launch).
2. **Read the preview** — the dotted line shows the first 1.6 seconds of
   flight: your launch direction and the first gravitational bend. It does
   *not* show the final approach — you have to feel the gravity out.
3. **Launch and learn** — your last flight stays on the chart as a faint blue
   trail, so each attempt teaches you the next adjustment.
4. **Win or lose** — hit the teal gate to solve the day. Grab the gold ⭐
   stardust shard near a planet for bonus glory. Run out of launches and the
   gate waits for tomorrow.
5. **Share** — copy your result (launches used, shard, streak) and paste it
   in the post's comments to compare lines with everyone else.

## What makes it a daily game

- **Fresh content every day, verified solvable.** Levels for 92 days
  (Dec 7, 2026 – Mar 8, 2027) are pre-generated and each one is proven by an
  offline solver: a one-launch solution exists, it is *not* a straight shot
  (gravity is mandatory), and it has aiming tolerance (neighbouring
  angle/power combos also win), so humans can actually hit it. See
  `tools/generate-levels.ts` and `tools/self-test.ts`.
- **Deterministic physics.** The preview, the animation and the solver all run
  the exact same simulation (`src/shared/physics.ts`), so what you see is
  what flies — no hidden randomness after launch.
- **Streaks & community.** Your streak lives on your device; the server keeps
  a per-day count of solvers and a 1/2/3-launch distribution in Redis, shown
  on the result card so every day feels shared.
- **Practice mode.** Already solved (or failed) today? Replay the same system
  for fun — practice flights never touch your result or streak.

## Tech

- **Devvit Web** — React 19 + Vite + Tailwind 4 client (canvas star chart),
  Hono server, Redis for daily stats. No external game engine, no assets
  downloaded at runtime; all art is drawn in code.
- **Structure**
  - `src/shared/physics.ts` — gravity simulation, level generator, solver
    (zero dependencies, runs under plain Node for testing).
  - `src/server/data/levels.ts` — 92 pre-verified daily levels (generated).
  - `src/server/routes/api.ts` — `GET /api/init` (today's level + stats),
    `POST /api/result` (record a solve once per user per day).
  - `src/client/game.tsx` — the game: canvas renderer, drag/keyboard aiming,
    flight animation, result card, share-to-comments.
  - `src/client/splash.tsx` — the lightweight feed entry point.
  - `tools/generate-levels.ts` — regenerates `levels.ts` with solver checks.
  - `tools/self-test.ts` — asserts every level's recorded solution wins,
    simulation determinism, and preview/flight consistency.

## Commands

> Requires Node ≥ 24.

- `npm install` — install dependencies
- `npm run dev` — playtest on Reddit (`devvit playtest`, needs `devvit login`)
- `npm run build` — build client + server
- `npm run deploy` — type-check, lint, then `devvit upload` (private upload;
  **do not publish for this hackathon**)
- `npm run login` — log the Devvit CLI into Reddit
- `npm run type-check` — `tsc --build`
- `npm run test:unit` — unit tests

Regenerate / verify levels without Reddit:

```bash
node --experimental-strip-types --no-warnings=ExperimentalWarning tools/generate-levels.ts
node --experimental-strip-types --no-warnings=ExperimentalWarning tools/self-test.ts
```

## Submitting (hackathon)

1. `npm run login` and `npm run deploy` (private upload — do **not** run
   `npm run launch` / publish).
2. In your test subreddit (< 200 members), use the app menu
   **"Create today's Daily Orbit post"** to make a public demo post.
3. On Devpost, submit the app listing link
   (`https://developers.reddit.com/apps/daily-orbit`), the demo post link,
   and a description. See `SUBMISSION.md` for the ready-to-paste text.

## License

BSD-3-Clause (see `LICENSE`).
