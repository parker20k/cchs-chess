# CCHS Chess: notes for Claude

This is Parker Knoettgen's chess site for Clifton-Clyde High School (USD 224, rural Kansas). It's live at https://cchschess.com and played by students at school, mostly on Chromebooks on school WiFi. Parker is 18 and owns the project. Ask before anything that can't be undone (publishing Firestore rules, deleting data, deploys that replace the live site).

## How Parker wants things written

No AI-writing patterns, in replies, comments or UI text:
- No puffery or promotional words, and no "delve / crucial / showcase / foster" style vocabulary.
- No "not just X, but Y", no forced groups of three, no "In summary" wrap-ups, no chatbot filler, no emoji.
- No scattered bold or bold-label bullet lists. Few em dashes.
- Use plain words and specific facts. UI copy is short and talks to students.

## Current setup

- **Hosting:** Cloudflare Workers project `cchschess`, static assets only. Until now Parker deployed by zipping the site (everything except `README.md`, `CLAUDE.md`, `firestore.rules`, `test/`, `LICENSE`) and uploading it in the dashboard ("Upload static files to update your Worker", then Deploy). `_headers` stops `/` and `/index.html` from being cached. Every `<script>`/`<link>` in `index.html` has a `?v=N` cache-buster, so bump the number of any file you change.
- **Firebase:** project `cchschess-4dd90`, Spark (free) plan, JS SDK 13.2.0 loaded by dynamic import from gstatic.
  - Auth is Google sign-in only, restricted to verified `@usd224.com` accounts. Anyone in `/admins` is let in too, which keeps Parker's Gmail admin account working.
  - The whole site needs sign-in now, bots included (`gate()` in `net.js`).
- **Firestore collections:**
  - `users/{uid}`: username, uname, avatar, rating (starts 150), rated, peak, rushBest, dailyDate, dailyStreak, dailyBest, lastSeen, busy, renamedAt, forceRename, nameLocked, blocked.
  - `users/{uid}/games`: finished-game records.
  - `usernames/{uname}`: `{uid}`, one per name.
  - `friendships/{a_b}`.
  - `games/{id}`: live games (seats, hb, moves, clock, last, status, result).
  - `reviews/{id}`: one shared Stockfish review per game, depth 14.
  - `reports`.
  - `admins/{uid}`: edited only in the console.
  - `emails/{uid}`: sign-in email, readable only by admins.
- **Rules:** `firestore.rules` is the source. It's published by pasting into Firebase console → Firestore → Rules → Publish. Rating changes are capped at ±48 per game. Blocked players can't change rating, name or puzzle scores.
- **Admin page:** Parker's moderation tools.
  - Search by username or email.
  - Rename to any name, optionally with Lock name.
  - Force rename.
  - Block / Unblock: a blocked player sees a "paused, improve your grades" screen and is hidden from leaderboards.
  - Blocked list.
  - Reports.
  - The old Ban system was removed on purpose; don't bring it back.

## Files

All plain scripts loaded by `index.html` in this order: `engine, core, piecesets, pieces, net, boardkit, live, game, review, badges, puzzles, pages`. Each file has a header comment saying what it does.
- `engine.js`: rules, SAN, the six bots (Wobbly Wally 100, Sir Grabs-a-Lot 350, Eddie the Eaglet 700, Bishop Bob 1000, Countess Checkula 1300, Grandmaster Goose 1600). `bot-worker.js` runs them off the main thread.
- `game.js`: the Play screen. Clocks, the New game window, paused bot games (`Paused`, 3-day expiry, so someone can leave a bot game for a friend's challenge without penalty).
- `live.js`: live games over Firestore (see "The clock problem").
- `net.js`: everything Firebase. Sign-in, `api`, presence, admin tools, the school-only gate.
- `review.js`: Stockfish 19 lite review with Lichess win%/accuracy formulas and move grades (Brilliant, Great, Best, Good, Inaccuracy, Mistake, Miss, Blunder).
- `puzzles.js` plus `data/puzzles.json` (8,366 Lichess CC0 puzzles): Puzzle Rush (3 min, 3 lives, 3 undos) and the Daily Puzzle. Parker said not to change the Rush difficulty ramp.
- `badges.js`: 21 badges, unearned ones shown as secret "?".
- `pieces.js` / `piecesets.js`: Lichess piece sets (credited in Settings → Credits) plus the original Classic set.
- `boardkit.js`: shared drag-and-drop and piece animation for every board.

## The clock problem (the current top priority)

Students' number one complaint: live-game clocks are wrong. Games end early or late, and players have lost a lot of rating. How it works now (`live.js`):
- Each player's browser runs its own clock and estimates the opponent's time.
- Moves are stamped with Firestore server time.
- When your clock is under 30 s, your device checks in every 5 s (`hb[uid]`).
- The opponent can claim a win on time only when your clock is past zero on their screen AND your device has been silent for 15 s. The claim is re-checked in a transaction.

It's still unreliable on school WiFi because there's no single authoritative clock; each browser guesses. Patching the Firestore approach was tried and didn't fix it. Parker has decided to move live games to Cloudflare.

## The plan: a Cloudflare referee (Durable Object)

- Each live game gets its own Durable Object (free plan, SQLite-backed). Both players connect over a WebSocket.
- The Durable Object is the only clock. It stamps each move on arrival, checks legality (reuse `engine.js`), applies increment, and ends the game itself when a flag falls. It does this with an alarm, so it works even if both tabs close. It also handles resign, draw offers and aborts.
- Clients only display the referee's clock, adjusted by measured ping. They never decide time results.
- The Durable Object verifies each player's Firebase ID token (RS256 JWT against Google's public keys, issuer `https://securetoken.google.com/cchschess-4dd90`, email ending in `@usd224.com` or uid in admins) so nobody can move for someone else.
- Reconnecting rejoins the same game with the clock still running.
- Challenges, friends, ratings and history can stay in Firebase. Decide how the final result gets trusted for rating updates. Options: the referee signs the result, or the referee writes it to Firestore with a service account.
- Deploying: server code means the dashboard zip upload is no longer enough. Preferred: connect this GitHub repo to the `cchschess` Worker with Workers Builds, so pushes deploy. The other option is Wrangler from Parker's PC. Keep serving the static site from the same Worker (assets binding).
- Let games already running on the old system finish there. Test with two simulated players under high lag, packet loss and closed tabs before anything goes live.
- Rating refunds for past clock losses: only if Parker asks. He said earlier to leave ratings alone.

## Testing

`test/` has Playwright scripts and a mock Firebase (`test/mockfb`, built on localStorage and BroadcastChannel) that replaces the gstatic SDK through `ctx.route`.
1. Serve the repo root on port 8765: `python3 -m http.server 8765`.
2. Run a script, e.g. `python3 test/t_live.py`.
3. Pages are opened as `?uid=<id>&email=<email>&dev=<unique>`. The `dev` value keeps the one-tab lock separate per simulated device.

`t_block`, `t_school`, `t_admin2`, `t_live`, `t_lag`, `t_misc`, `t_pz` and `t_pages` were passing as of December 11, 2026. Older ones may need small updates.
