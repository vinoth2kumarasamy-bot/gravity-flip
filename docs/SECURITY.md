# Security audit and decisions (30 Dec 2026, version 3.4.0)

## What was inspected
One HTML5 canvas game in `index.html` (JavaScript, WebGL2). Before this work: no server, no accounts, no database, no purchases, no multiplayer, no Android project. Everything was saved in the browser.

## Findings
| # | Level | Finding | Status |
|---|---|---|---|
| 1 | High for any online use | Scores and progress live only in the browser, so anyone can edit them | Fixed online: the server never accepts a score, it replays the taps (ANTI_CHEAT.md). Offline progress can still be edited, and affects only that player |
| 2 | Medium | A damaged or edited save stopped the level screen from opening. Shown on the old version, gone on the new one | Fixed: every value is checked when loaded |
| 3 | Low | Test tools (`__GF`) were open to everybody in the released game | Fixed: they exist only when a test asks for them; the gate checks it |
| 4 | Low | No Content-Security-Policy | Fixed on the game server. A copy on GitHub Pages cannot send these headers |
| 5 | High, found while building | File-serving add-on `@fastify/static` had 4 published path/guard weaknesses | Removed. The server can reach only 7 fixed files |
| 6 | High, found while building | The "number of proxies" setting is ignored by this Fastify version, so all players would have shared one request limit | Fixed: proxy addresses are listed instead; a test covers it |
| 7 | Medium, found while building | "Your place" counted thousands of rows for each request | Fixed: counts to 1,000, then shows 1000+ |
No Critical finding was seen. No keys or passwords were found in the files or the git history.

## How it is protected
- **Accounts:** scrypt password hashing (N=2^15, r=8, p=3), at most 4 at a time. Random sign-in keys, stored only as hashes. The short key lives 15 minutes in memory; the long one is in a cookie page scripts cannot read, changes at every use, and closes the session if an old one comes back.
- **Guessing:** growing waits per account and network, and more loosely per account, so a stranger cannot easily lock a player out.
- **Other websites:** strict cookie, exact origin check, own header. No CORS.
- **Input:** every request has a strict schema. Unknown fields are refused. All database text uses parameters.
- **Privacy:** no email, phone or real name is asked. Network addresses are stored only as keyed hashes. Security events are kept 90 days, sign-in history 180 days. Players can download or delete their data.
- **Admin:** role plus authenticator code, each code once, 8 hours. Actions go in a sealed log.

## Known limits (please read)
1. No email, so a player who loses both the password and the recovery codes cannot get back in.
2. The server uses one database user that owns the tables. Someone with that password could switch off the log's lock; the seal then shows the change, unless they also rebuild every later seal. Store a copy of the newest seal elsewhere.
3. Request limits are kept in memory for one server process. With several processes they must move to shared storage.
4. "Pip" bonuses and Rush Boosts in a run are declared by the phone and only limited to real values. The advantage is small (8 px magnet, 25 starting energy).
5. A determined person can compute a perfect run with a program and send it in real time. No game can fully prevent this; see ANTI_CHEAT.md.
6. Hiding or renaming the game code is not done: the page is public JavaScript, so it would not add real security. Certificate pinning, Android Keystore and tamper checks wait until there is an Android app.
7. No outside security company has tested this. "Secure" here means: the listed attacks were tried and failed.
