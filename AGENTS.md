# Daily Orbit — agent notes

Devvit Web app (React 19 + Vite + Tailwind 4 client, Hono server, Redis).
Entry: `devvit.json` (app name `daily-orbit`, splash + game entrypoints).

## Architecture

- `src/shared/physics.ts` — the whole game core: gravity sim, level
  generator, solver. Zero dependencies, erasable TS only. The client preview,
  the flight animation and the offline solver MUST keep using this one
  `simulate()` — never re-implement flight math elsewhere.
- `src/server/data/levels.ts` — generated, 92 pre-verified daily levels.
  Regenerate with `tools/generate-levels.ts`, verify with
  `tools/self-test.ts` (both run under plain Node, no npm install needed).
- `src/server/routes/api.ts` — `GET /api/init`, `POST /api/result`. Only
  `redis.get/set/incrBy` are used (no hash commands).
- `src/client/game.tsx` — canvas game. `src/client/splash.tsx` — feed entry.
- `src/client/index.css` — all custom styling (Tailwind import + plain CSS).

## Rules

- Never change flight physics in one place only: preview, animation and
  solver share `simulate()`. After any physics change, re-run the generator
  and the self-test — every level must still solve with margin >= 3 and must
  not be a direct shot.
- New levels are date-keyed (UTC). Day #1 = 2026-12-08.
- Do NOT publish the app (`devvit publish`) for the hackathon — private
  upload only. Demo post goes in a test subreddit (< 200 members).
- Practice mode must never write results or touch the streak.
