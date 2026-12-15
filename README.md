# GIN421 Operating Systems Lab Guide

The [published guide](https://domenico-labaki.github.io/gin421-lab-reference/) is a standalone HTML file. It includes all five labs, their interactive theory panels and the offline arcade. Extra Fizz and Night Shift share a Worker and player accounts. Each game has its own leaderboard.

## Players

Open the Den terminal and run `game` for Extra Fizz or `spiderman` for Night Shift. Choose a unique public nickname and register a passkey. If the passkey prompt fails, is cancelled or is unavailable, registration automatically continues with a recovery key alone. Save the one-time key privately before continuing. It is the only recovery method for key-only players. A valid browser session signs you in automatically. `recover` supports a saved passkey or a recovery key with an optional replacement passkey. Using a backup key revokes prior credentials and sessions. No email reset is available.

Scores submit automatically on the third lost life. Back and Escape abandon an unfinished run. Use `leaderboard` for both top tens or press L on either title or game-over screen for that game. Night Shift awards one point per meter and 100 per knockout, plus 50 for ranged opponents. `profile` shows your personal best. `logout` removes the browser login. Opening the downloaded guide directly or losing service before a run gives local play only.

## Architecture and privacy

The Worker stores public nicknames and personal bests, passkey public records, and hashes of session and recovery credentials. Only names, scores and ranks are public. The browser stores a session token in IndexedDB. All GitHub Pages projects sharing the hostname share the same browser origin. Maintain that entire origin as trusted code. No device fingerprint is collected.

Each ranked run gets a server ID. Extra Fizz uses a server seed and up to 600 input samples per segment. Night Shift uses a fixed city and up to 360 samples per segment. The Worker replays them at 120 ticks per second, checks elapsed time and accepts the final result only after the simulation loses the third life. A D1 trigger commits each player's highest verified score atomically. This does not prevent automated play. Unfinished runs expire after two hours. A finished run interrupted by network failure retries while open and on a subsequent signed-in launch within that window. Sessions expire after 180 days of inactivity at most. Temporary records are cleaned opportunistically.

## Development

Use Node 24. In `backend` run `npm ci`, then `npm test`. For a local D1 run, use `npx wrangler d1 migrations apply gin421-arcade-db --local`. Set a random local RECOVERY_PEPPER in an ignored .dev.vars file and start `npx wrangler dev --local --port 8791 --var ORIGIN:http://localhost:8891`. The development page must use that exact origin and point at the local API. Never reuse production credentials in tests.

The frontend source is inline in index.html. The FizzCore bundle is built from shared/fizz-simulation.js using esbuild. Night Shift runs the same shared/night.mjs code in the browser and the Worker. Run `npm run bundle` in backend after changing the simulation or inline scripts to update the embedded bundle and CSP hashes. Set ARCADE_URL to override the Worker URL for a local build. Build the production version again before committing.

## Operations

Use only the Workers Free tier. Use an isolated Worker and database for a fork, replace the public D1 identifier and origin, and select independent rate limit namespaces. The existing configuration targets the live project. Keep the recovery pepper in the Worker secret binding. Changing it invalidates existing backup keys. Never put OAuth credentials, session tokens or a pepper in source control. Apply migrations only to the intended database. Deploy the matching Worker and HTML together. Roll back to matching versions on both services when changing the simulation.

Free limits are shared by the account. Monitor Worker CPU and errors and D1 usage in Cloudflare. Free quota exhaustion can interrupt online features. No subscription upgrades are required. The copy of SimpleWebAuthn Browser embedded in the guide is covered by backend/SimpleWebAuthn-LICENSE.md.
