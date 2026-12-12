# CCHS Chess

Chess for Clifton-Clyde High School, live at https://cchschess.com. Made by Parker, 2026.

Play bots or classmates (live, rated), review your games with Stockfish, climb the leaderboard.

## What's in here

- `index.html`, `css/`, `js/`: the site. Each file in `js/` does one job; see the comment at the top of each.
- `img/`, `favicon.ico`: logo and icons.
- `firestore.rules`: the Firebase security rules (paste into Firebase → Firestore → Rules).
- `stockfish-19-lite-single.js` / `.wasm`: Stockfish 19 (stockfish.js build), used for game review.
- `licenses/`: license texts for Stockfish and the piece sets.
- `_headers`: tells Cloudflare not to cache the page itself.

## Deploying

Right now: zip everything except `README.md`, `CLAUDE.md`, `LICENSE`, `firestore.rules` and `test/` (files at the top of the zip), then upload it to the `cchschess` Worker in Cloudflare as a new production deployment. This will change when live games move to a Cloudflare referee; see `CLAUDE.md`.

`test/` holds Playwright tests that run the site against a mock Firebase (see `CLAUDE.md`).

## License

GPL-3.0 (see `LICENSE`). Stockfish is GPL-3.0. Standard and Merida pieces are GPL-2.0-or-later, Chessnut pieces Apache-2.0; credits are in Settings → Credits and `licenses/README.txt`.
