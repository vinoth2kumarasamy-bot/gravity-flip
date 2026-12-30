# Backend
One Node.js 22 program (a "modular monolith") and PostgreSQL. Two add-ons only: `fastify` and `pg`.
**Why Node and not Python/FastAPI, your usual choice:** the server must run the game's own JavaScript to replay runs. Copying the physics into Python would give two versions that slowly drift apart.

| File in `server/src` | Job |
|---|---|
| `app.js` | Addresses, request checks, limits, headers |
| `auth.js`, `crypto.js` | Accounts, sessions, recovery, second factor |
| `engine.js`, `engine-worker.js`, `replayer.js` | Replays runs in worker threads, with a time limit |
| `runs.js`, `anticheat.js` | Tickets, results, hints |
| `boards.js`, `saves.js`, `social.js`, `admin.js` | Leaderboards, cloud save, friends, admin |

In the game, `server/public/online.js` adds the Online button. Only the server adds it to the page, so the offline copy has no button that does nothing. Sending is retried with growing waits, and up to 30 runs wait on the phone when there is no internet.

**Growing later:** sessions are in the database, so several copies can run behind a load balancer. First move the request limits to shared storage (for example Redis). No microservices are needed.

**Left out on purpose:** matchmaking, lobbies, chat and voice (single-player game); purchases and receipts (nothing is sold).
