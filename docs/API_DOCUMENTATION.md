# API
Base `/api/v1`. Changes need the header `x-gf: 1` and the game's own origin. Signed-in calls need `Authorization: Bearer <short key>`. Errors: `{"error":"code"}`. 429 has `retry-after`.
| Call | Does |
|---|---|
| `POST /guest`, `/register`, `/login`, `/refresh`, `/recover`, `/logout` | Sign in. `/register` while signed in as a guest keeps everything |
| `GET/PATCH /me`; `POST /me/password`, `/me/recovery-codes`, `/me/notices/read`, `/me/appeal`, `/me/delete`; `GET /me/export` | Profile |
| `GET /me/sessions`, `DELETE /me/sessions/:id` | Devices |
| `GET/PUT /save`, `GET /save/versions`, `POST /save/restore` | Cloud save |
| `POST /runs` `{board}` | Ticket |
| `POST /runs/finish` `{id,ticket,v,cfg,ev,n,score}` | Send a run. `ev` = `[[step, 1 flip / 2 freeze / 3 rush / 4 continue], ...]`. Safe to repeat with the same `id` |
| `GET /boards?board=&period=&scope=&offset=`, `/boards/history` | Leaderboards |
| `GET/POST /friends`, `POST /friends/act`, `POST /reports` | Friends, block, report (report has no button in the game yet) |
| `/admin/*` | Admin role and second factor only |
| `/healthz`, `/readyz` | Is it running; is the database reachable |
