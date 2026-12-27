# Krikbuzz Live

Follow a simulated T20 between Mumbai Tigers and Delhi Falcons. The demo starts on server boot and runs without spectators. Sign up for predictions and moderated chat, or ask a question as a guest. The score, game number, leaderboard and answers come from PostgreSQL.

**Start with [Mac installation and dual local AI](MAC.md)** · [Hosted inference](GROQ-CHAT.md) · [Deployment](DEPLOYMENT.md) · [File-by-file changes](CHANGELOG.md)

[Fan Chat setup, upgrade and two-fan test](FAN_CHAT.md) · [Architecture and interview guide](ARCHITECTURE.md) · [API examples](API.md) · [Tests, results and evaluation checklist](TESTING.md) · [Earlier desktop capture](frontend/tests/evidence/desktop.png) · [Earlier mobile capture](frontend/tests/evidence/mobile.png)

## Using this release

This ZIP includes the full frontend and backend, all database migrations, the private local model launcher and the tests. No older patch is required. Extract it in a new folder. If upgrading, copy your private `backend/.env` into the new backend **before** running setup. Keep your old source folder until you have checked your own edits. If starting fresh, the supplied environment files contain blank secrets.

**For full AI**, keep `LLM_CHAT_ONLY=false`. The previous troubleshooting setting `true` switches commentary, highlights and Ask to rules. If a limited account cannot support one call per ball, see [Groq capacity and optional local AI setup](GROQ-CHAT.md). The backend can now reserve the primary account for moderation and use an independent provider for the rest of the match.

The commands below assume provider triples in backend/.env. For local inference, start Terminal A as described in MAC.md. Prefix AI checks and server launches with the local wrapper, for example `npm run local -- test:ai` and `npm run local -- dev`. Use `npm run doctor:ai` for a configuration check with no network call. Revoke any key you have shared.

## First run

Use Node 22.13+ (Node 24 LTS recommended), npm and a PostgreSQL database. Run everything in the folder with this README. Windows users can run the npm commands in PowerShell. Shell examples using export or curl use a POSIX shell.

~~~sh
cd krikbuzz
npm ci
npm run setup
~~~

Open `backend/.env`. Paste the PostgreSQL connection URL after `DATABASE_URL=`. Both environment templates intentionally ship with no database URL or signing key. Setup creates a private JWT signing secret when absent. Re-running setup preserves existing values. If your database provider gives you a choice, use a direct URL or session pool that supports transactions. Use the provider's TLS settings. Never put a database URL in the React app.

~~~sh
npm run db:migrate
npm run db:seed
# Use these next commands with authorized provider settings in backend/.env
npm run doctor:ai
npm run test:ai
npm run dev
~~~

Open **http://localhost:5173**. Vite proxies HTTP and WS to port 4000. The same server serves the built SPA on port 4000 after `npm run build` and `npm start`. Stop the dev command before starting the production build on the same port. For local production-build testing leave NODE_ENV at development, use localhost on port 4000, and remove any old service worker if testing the dev site. The installable shell only runs on the built version.

**AI configuration matters.** With no provider, scoring, replay, predictions, rankings, the scorecard and common questions run. The server labels generated-by-rule commentary and summaries as fallbacks. It refuses unmoderated chat with 503. No live AI credits, login, admin account, external database or push credentials ship in this kit.

### Optional local database instead of a hosted URL

Docker Compose defines PostgreSQL 17 and Redis 7, bound only to loopback. Supply an unguessable shell password. Keep it for later Compose commands. On first boot the password initializes the named PostgreSQL volume. Changing the variable later does not change an existing volume's password.

~~~sh
export POSTGRES_PASSWORD="$(openssl rand -hex 24)"
docker compose up -d postgres redis
docker compose exec postgres pg_isready -U cricket -d krikbuzz
docker compose exec postgres createdb -U cricket krikbuzz_test
export DATABASE_URL="postgresql://cricket:${POSTGRES_PASSWORD}@127.0.0.1:5432/krikbuzz"
export TEST_DATABASE_URL="postgresql://cricket:${POSTGRES_PASSWORD}@127.0.0.1:5432/krikbuzz_test"
export REDIS_URL=redis://127.0.0.1:6379
export TEST_REDIS_URL=redis://127.0.0.1:6379
~~~

Run createdb only once, after PostgreSQL is ready. These shell exports override the blank file values for the current terminal. Persist private values in your local backend/.env if desired. Continue from the migration step. Single-instance use works with REDIS_URL empty. For manual external URLs, percent-encode special characters in credentials.

### AI, notifications and roles

1. Use an OpenAI-compatible provider that supports chat completions with JSON object responses. Set `LLM_BASE_URL` to the base including the provider's version segment, for example `https://api.groq.com/openai/v1`. Set `LLM_API_KEY` and `LLM_MODEL` to values from that account. Do not include /chat/completions in the base. Use HTTPS. Restart and run `npm run test:ai -- --quick-chat` for a short check, or `npm run test:ai` for every AI feature. This check reads only LLM settings and can run before DATABASE_URL is set. The application and migrations still require PostgreSQL. You can run `npm run test:ai -- --chat` separately to check ten harmless messages and one threat against your model. These checks consume provider credits. Allow at least 30 commentary calls/minute at a two-second cadence, plus Ask, moderation, highlights and retries. Check both token and daily limits. A continuous demo can use about 43,200 commentary calls per day. Set provider spending limits before enabling it.
2. Fans self-register. For an admin, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` temporarily, run `npm run admin:create` and remove the bootstrap values. The password must have at least eight characters. Use a long unique one. Existing fans cannot become admins through this command. A repeated call for the same admin leaves the password unchanged. Sign in and open /admin to inspect job outcomes and manually add one delivery.
3. Generate VAPID keys locally with `npx web-push generate-vapid-keys`. Set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` (a real mailto: contact). Restart. In a supported browser on HTTPS or localhost, open the built site, sign in and opt in under Profile. Alerts track demo wickets. Denied permission, browser policy or unsupported push services can prevent delivery. Use the same control to unsubscribe. iOS may require installation on the home screen.
4. Ask supports typed questions and browser speech recognition where available. Microphone use starts only on a button press. The browser or its speech provider may process dictation. Edit the transcript before submitting. Example questions include “Who is the top scorer?”, “How many runs has Arjun Rao scored?”, “How many boundaries?” and “What is the required run rate?”.

### Configuration reference

| Keys | Meaning |
|---|---|
| NODE_ENV, HOST, PORT | development, 0.0.0.0 and 4000 by default. Production enables secure cookies and HSTS. |
| CLIENT_ORIGIN | Exact browser origin, no path or trailing slash. Use http://localhost:5173 for dev. |
| DATABASE_URL, TEST_DATABASE_URL | App URL and separate disposable database ending in _test. Integration tests create a unique schema. |
| JWT_SECRET, JWT_EXPIRES_IN, REFRESH_TTL_DAYS | Shared signing secret, access lifetime (1h), rotating session duration (7 days). |
| ADMIN_EMAIL, ADMIN_PASSWORD | Explicit CLI provisioning only. |
| LLM_BASE_URL, LLM_API_KEY, LLM_MODEL | Server-side model provider settings. |
| LLM_CHAT_SLOTS | Moderation capacity across gateways. Default 3, local launcher 1. |
| LLM_GROUP, MATCH_LLM_GROUP, CHAT_BACKUP_GROUP | Optional quota identifiers. By default requests to the same origin share a budget. |
| CHAT_BACKUP_ENABLED, CHAT_BACKUP_BASE_URL, CHAT_BACKUP_API_KEY, CHAT_BACKUP_MODEL | Explicit opt-in and separate credentials for independent failover moderation. Disabled by default. |
| MATCH_LLM_COMPACT | Use constrained llama.cpp caption and intent generation. Set by the local launcher. |
| LLM_CHAT_ONLY | false by default. A temporary true value limits AI to moderation. |
| MATCH_LLM_BASE_URL, MATCH_LLM_API_KEY, MATCH_LLM_MODEL | Optional separate match provider. Set all three or leave all blank. See GROQ-CHAT.md. |
| LLM_TIMEOUT_MS, LLM_CONCURRENCY | Per-attempt timeout and total provider slots for match work across gateways. Defaults 4500 ms and 3. Moderation caps each attempt at 5000 ms. |
| SIMULATOR_ENABLED, BALL_INTERVAL_MS | true and 2000. Keep enabled for evaluation. Never exceed 2800. |
| REDIS_URL | Shared Redis connection for multiple gateways. Use TLS on remote networks. TEST_REDIS_URL is a separate shell setting for test:cluster. |
| VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT | Web Push identity. Only the public key reaches the browser. |
| VITE_API_BASE, VITE_WS_PATH, API_PROXY_TARGET | Public paths /api, /ws and Vite-only backend proxy http://localhost:4000. |

### Where to edit

| Change | Start here |
|---|---|
| Color scheme, fonts, page width | frontend/src/styles/tokens.css, globals.css |
| Header and brand | frontend/src/components/appHeader/, frontend/public/mark.svg |
| Live scoreboard, team shields and over chips | frontend/src/components/scoreboard/, teamBadge/ and overStrip/ |
| Sign-in form | frontend/src/components/login/login.jsx and login.module.css, common/accountForm/ for shared fields |
| Tabs or routes | frontend/src/routes/tabs.js, App.jsx and pages/matchCentre/ |
| Fan Chat, history and moderation | frontend/src/components/fanChat/, hooks/useChat.js, services/chatApi.js, backend/src/modules/chat/, ai/moderation.js |
| Live replay or offline state | frontend/src/hooks/useMatchSocket.js, store/matchReducer.js, sw.js |
| Team names and rosters | backend/src/db/seeds/demo.js for a new DB. Use a new migration to change existing data without erasing history. |
| Cricket rules and scoring | backend/src/cricket/rules.js, scoring.js and innings.js |
| Round locks and points | backend/src/modules/predictions/, cricket/rules.js, corresponding UI and SQL checks |
| API and AI behavior | backend/src/modules/matches/matches.routes.js, modules/ask/, ai/, jobs/worker.js |
| Schema or indexes | Add a new ordered .sql file in backend/src/db/migrations/ and run db:migrate. Avoid editing a migration already applied. |
| Browser and gateway tests | frontend/tests/match.spec.js, backend/tests/, backend/scripts/load.js |

Every page and visual component has a same-name JSX and CSS Module. Keep browser APIs in hooks or services. The React tree uses one room connection across tabs. Public history can be cached, user sessions and pending picks cannot.

## Production deployment

See the [deployment runbook](DEPLOYMENT.md) for the model topology, HTTPS reverse proxy, replica setup, rollout and device checks.

1. Choose an always-on Node web service or VM with WebSocket upgrades, persistent PostgreSQL and TLS. Avoid a static-only host, a serverless route with a short timeout or an instance that sleeps between visitors. Place the app and database in the same region.
2. Deploy the krikbuzz directory with package-lock.json. Build with `npm ci --include=dev && npm run build`. Apply `npm run db:migrate && npm run db:seed` once as a release task using runtime secrets. Start each process with `npm start`. Bind the assigned PORT on 0.0.0.0.
3. Provide NODE_ENV=production, CLIENT_ORIGIN matching the exact HTTPS site, DATABASE_URL, strong JWT_SECRET and all needed provider settings via the hosting secret manager. Never commit .env files. Share keys and databases across replicas. Use the same Redis server for multi-instance delivery. Keep SIMULATOR_ENABLED=true and LLM_CHAT_ONLY=false for evaluation. Use sufficient model capacity and monitor AI job outcomes.
4. Terminate TLS at the edge. Forward /api, /ws and all SPA routes to the same service. Preserve Origin and the WebSocket upgrade headers, disable buffering on /ws and allow more than 60 seconds of idle time. Deny direct public access to PostgreSQL and Redis. Place auth and Ask throttles at the edge too. The included Express limits use the direct peer address. Behind a proxy, configure trusted hops for your topology before relying on per-IP limits. Do not trust arbitrary forwarded headers.
5. Use /api/health for liveness. Check /api/matches/demo twice a few seconds apart to verify database and simulator progress. Watch CPU, outbound bandwidth, database pool pressure, job ages, rate-limit errors, worker lag, delivery gaps and socket close codes. Back up PostgreSQL. Budget disk for the permanent delivery log and job records. The short-lived outbox is pruned after one day.
6. Rotate secrets at the provider and redeploy every replica together. Replacing JWT_SECRET invalidates old access tokens. To end sessions as well, revoke refresh sessions in a controlled maintenance operation. Changing the VAPID identity requires affected devices to subscribe again.
7. Run the hosted checks below with the authorized evaluation origin. Do not point load tests at unrelated sites.

~~~sh
export SITE=https://your-host.example
curl -fsS "$SITE/api/health"
curl -fsS "$SITE/api/matches/demo"
npm run test:realtime -- "$SITE" demo
~~~

### Troubleshooting

- **Missing DATABASE_URL or JWT_SECRET** — run setup from the root, verify backend/.env and supply a URL. Never paste credentials into an issue.
- **Origin denied or socket reconnect loop** — match CLIENT_ORIGIN to the address bar, including port, and enable WebSocket forwarding. In dev use localhost consistently.
- **Chat paused or 503** — verify the account quota, model, JSON mode and base URL with test:ai. Incorrect AI output is rejected.
- **No offline shell** — build first, use a supported secure context and visit once online. Check service worker registration and IndexedDB access.
- **Port collision** — stop the old server or change PORT and the frontend proxy together. If Vite is using a new origin, update CLIENT_ORIGIN too.
