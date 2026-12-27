# Verification and evaluation checklist

**Local release verification.** No scores are assigned. Production latency over the public internet, physical device integrations and your Mac remain separate acceptance checks. The [captured output](backend/tests/evidence/submission.txt) is for this repair. Earlier screenshots and other text files in the evidence directories are historical.

## Environment and reproduction

Linux x86-64, AMD EPYC 9V74 host with a two-core CPU quota and 8 GiB memory limit. Node 24.22.3, npm 11.19.1, PostgreSQL 19, Redis 7.4.6, Chromium, llama.cpp build 13721 (9835ebd03). Real local Qwen2.5-1.5B-Instruct Q4_K_M on two loopback endpoints, 1 thread/slot on chat and 2 threads/2 slots for match work. Full AI, 12-second configured timeout, 5-second moderation attempt cap and normal 2,000 ms ball target. No Groq key, paid calls or production data were used. See [Mac setup](MAC.md) for exact model and hash.

Use the root with package.json. Set DATABASE_URL in backend/.env for your app. For integration, Playwright, cluster, provider and mixed runs set a **separate** TEST_DATABASE_URL ending in _test without connection options, with permission to create schemas. Each test owns a fresh schema. Install the browser once with `npx playwright install chromium` if system Chromium is absent. Export TEST_REDIS_URL in the shell for test:cluster, e.g. `export TEST_REDIS_URL=redis://127.0.0.1:6379` for a private disposable local Redis. Avoid pointing these commands at public infrastructure.

### Command matrix

The local wrapper injects both credentials privately. For example `npm run local -- test:ai --quick-chat` runs `npm run test:ai -- --quick-chat`. Use plain commands only when your backend settings already configure both services. Stop other app simulators before real mixed benchmarks. Leave both inference processes running.

| Command | Observed local result | Dependencies and scope |
|---|---|---|
| npm ci --prefer-offline --no-audit | Installed 498 packages from the lockfile | Fresh extraction and writable npm cache. npm warned about ESLint 9 end of support. |
| npm run setup, twice | Same file bytes, blank URL preserved and generated JWT retained, mode 600 | Extracted templates. No real secrets in ZIP. |
| npm run db:migrate and npm run db:seed | migrate complete, seed complete | Disposable app PostgreSQL. Upgrade tests start at 001 and at a saved transition. |
| npm run admin:create | admin complete | Temporary operator details. No fixed admin password. |
| npm run doctor:ai | Correctly rejected missing configuration with exit 2. Both services configured via wrapper. | No inference or database required. |
| npm run test:ai -- --quick-chat | One allow | Real local inference without publishing. |
| npm run test:ai | Verified moderation, commentary, highlights and question parsing | Real endpoints. Does not exercise fan-out. |
| npm run test:ai -- --chat and --safety separately | 10 benign samples and one targeted threat passed. 9 additional safety cases passed. | Real moderation pipeline plus fast screen. Includes English, Hindi, Hinglish, emoji, sarcasm, obfuscation and prompt override. |
| npm run test:ai -- --scope | 12 supported questions classified twice after prompt refinement | Real model. Includes named batter, leading bowler, wicket count, run rates, target and selected over. |
| npm run lint | Passed ESLint and React folder checks | JSX component names and CSS Module pairs. |
| npm test | **20 passed** in 10 files | Vitest, server units, components and reducers. Provider doubles confined to tests. |
| npm run build | Production build complete, 1,766 modules, main JS 316.17 kB / 102.90 kB gzip | Vite, assets and offline shell. |
| npm run test:integration | **16 passed** in 6 files | Real PostgreSQL, HTTP, raw sockets, controlled provider and push doubles. |
| npm run test:e2e | **10 passed** | Chromium, isolated contexts, real server, PostgreSQL and controlled provider. |
| npm run test:cluster | 50 readers, 500 chat receipts, maximum 16 ms from DB timestamp, 10 saved posts recovered after restart | Two Node gateways, Redis, real PostgreSQL, controlled inference. Concurrent fifth-slot race produced 201 and 429. |
| npm run test:chat:provider | Two independent browser accounts received both approved posts once. Threat blocked with 422. | Real model, no commentary workers in this focused test. |
| npm run test:ai:mixed and npm run test:ai:mixed -- --long | See below | Real local models, 2 fans, guest, browser UI, PostgreSQL, sockets and active workers. |
| npm run dev and npm start, separately | Health, real socket, rising seq and deep links passed on both | Local wrapper, production build for start, loopback test origin. |
| npm audit --omit=dev | 0 known vulnerabilities reported | Point-in-time production dependency audit. |
| docker compose config -q | Passed | Configuration validation. Tests used running local services. |

## Live model evidence

The initial repair reproduction returned 503 for both new fans during one provider cooldown. No unapproved rows appeared. Both explicit retries produced 201 after recovery. Unsupported qualifiers could become the current score, and a finished game exposed a null target followed by over 2. The original browser suite also encountered a stale over during login. The UI test waits for a viable window, while separate lock-race tests still require stale and duplicate picks to fail. A CLI test exceeded its five-second harness timeout during concurrent browser work. Its subprocess allowance is now 20 seconds. An additional clean run caught a timing assumption in the provider test. Chat had recovered while the commentary job was still pending. The test now simulates exactly one match-provider throttle and observes the delayed job independently, checking both the final AI status and the exact number of provider calls. All 16 integration tests passed on rerun. Application and load-test deadlines are unchanged.

A cold probe once confused the leading bowler and wicket count. The guard refused that answer. A general prompt rewrite then misclassified a named batter and was discarded. Targeted examples plus the restricted classification vocabulary passed two complete 12-question reruns. This small set does not establish open-ended accuracy. Unknown or unsupported wording can receive a refusal.

### Mixed measurements

Times are milliseconds. Chat starts when the fan submits and ends when the peer browser displays the saved text. Exclude the deliberately blocked threat. Delivery-to-patch starts at the database delivery timestamp. One cold observation has identical empirical p50, p95 and maximum, which is not a statistical guarantee.

| Run | Cold or first chat | Later chat p50 / p95 / max | AI patches, p50 / p95 / max | Outstanding at stop, drain | Longest ball gap |
|---|---|---|---|---|---|
| Fresh model processes, 30 scripted balls | Cold 9,237, one timeout and retry | 2,970 / 4,915 / 4,915 across 3 | 30/30, 2,794 / 5,397 / 12,616 | 3 jobs, 4,249 ms | 2,222 |
| Warm repeat with final intent examples, 30 scripted balls | First post 2,677 | 2,684 / 3,274 / 3,274 across 3 | 30/30, 3,077 / 9,904 / 22,165 | 3 jobs, 4,833 ms | 2,395 |
| Warm random match through game 2 | First post 1,969 | 2,197 / 3,487 / 3,487 across 6 | 246/246, 2,014 / 12,537 / 29,798 | 2 jobs, 3,208 ms | 2,340 |

- The first cold run lasted 61.27 s of input. Four safe posts got 201, one threat got 422, two AI-interpreted top-scorer questions returned Arjun Rao with 21 runs at seq 10 and 26. The scripted innings ended at 23 for 10. The three selected lines were “0 extras.”, “23 runs for 10 wickets.” and “20 legal deliveries.” Two commentary and two summary job reclaims occurred. There were no fallback lines.
- The warm repeat used the final question classifier, ran 62.124 s of input and reached the same two answers and three highlights. All four safe messages appeared once in both browsers and the guest view. One threat received 422. The two ten-ball samples of pending work were 1 and 4, then 3 at input end. Five additional commentary claims and one summary reclaim occurred. Every job finished with AI output.
- The sustained run used real random outcomes over 517.35 s, including two innings and the next game's first delivery. Seven approved posts, one blocked threat, two grounded answers. Kabir Shah led on 10 runs at seq 10 and 14 runs at seq 26. All 246 delivery jobs and both summaries finished as AI. There were 25 additional commentary claims under contention, 246 actual commentary calls, zero provider errors and zero fallback outcomes. Browser checks compared stored lines, socket events and the previous game's scorecard. The selected lines were “5 extras.”, “165 runs for 3 wickets.”, “120 legal deliveries.” and “1 extras.”, “170 runs for 4 wickets.”, “119 legal deliveries.” The renderer now uses the singular “1 extra.” The original log is preserved.
- At ten-ball intervals the long-run pending counts were 1, 1, 1, 1, 3, 1, 1, 1, 2, 1, 1, 2, 5, 3, 1, 2, 1, 3, 1, 2, 6, 7, 4, 2. The queue recovered during this run. CPU-intensive checks overlapped portions of it. Patch latency was sometimes high even though every live score kept moving. The long test preceded the final Ask examples, token accounting and singular wording changes. Rerun it on the presentation machine.
- The short run's provider-reported input/output totals were 2,653/384 for 30 commentary calls, 662/30 for 5 metered moderation calls, 224/12 for 2 questions and 109/14 for 1 summary. The timed-out request had no reported token count. At the measured average, 30 commentary calls/minute alone need about 3,037 tokens/minute or 4,373,280/day. At the [example traffic mix](GROQ-CHAT.md) the approximate total is 4,924 tokens/minute or 7.09 million/day before retries. Tokenizers, reasoning overhead and limits vary. Count both requests and tokens.
- The first request can be slow. Follow MAC.md and run the quick probe before inviting fans. Neither a ten-message safety check nor a 50-reader load test verifies 50 simultaneous model requests. Larger rooms need separately sized moderation capacity.

### Raw WebSocket measurements

Production build with real AI configured, private loopback clients and the simulator active. Each window starts after catch-up, verifies 30 new sequences against REST, and then disconnects five clients for several deliveries. Both runs recovered in order before the next live ball. No missing receipts, gaps or duplicates in either window. Each maximum plus clock uncertainty was below 1,000 ms. These are same-machine measurements, not internet latency.

| Gateways | Window | Receipts | p50 / p95 / p99 / max ms | Clock uncertainty ms | Max gap ms | Sample REST ball bytes |
|---|---|---|---|---|---|---|
| 1 | 3–32 | 1,500 | 19 / 210 / 232 / 232 | 2.5 | 2,257 | 2,059 |
| 2 with Redis | 41–70 | 1,500 | 47 / 133 / 143 / 144 | 4.5 | 2,352 | 2,413 |

Use an already running app for the first command. For the second, start two production builds with the same database, JWT, Redis and provider settings and distinct ports. Replace ports with the intended targets. The measurement tool checks both clocks and fails when timing uncertainty is too large. Test the actual authorized HTTPS site again before grading.

~~~sh
npm run test:realtime -- http://127.0.0.1:17554 demo
npm run test:realtime -- http://127.0.0.1:17554 demo http://127.0.0.1:17555
npm run test:realtime -- "$SITE" demo
~~~

## Rubric and remaining acceptance checks

Backend paths below are relative to backend/src, frontend paths to frontend/src. Tests are under backend/tests or frontend/tests.

| Requirement | Implementation and reproduction | Local outcome and remaining work |
|---|---|---|
| M1 · Auth and roles | modules/auth, middleware/auth.js, integration/contract.test.js. Sign up, log in, rotate refresh tokens and try simulate as a fan. | Passed local role, identity and session checks. Provision a unique live admin privately. |
| M2 · Live data | cricket, db/migrations, modules/matches. Run unit and integration tests for illegals, free hits, run rate, stored seq and loops. | Passed. Demo advanced through two innings and rollover. Verify the hosted scheduler stays awake. |
| M3 · Realtime | realtime/hub.js, replay.js, outbox.js, hooks/useMatchSocket.js. Repeat the load commands above and disconnect. | Both local windows passed. Public HTTPS/WSS still unverified. |
| M4 · Predictions | cricket/rules.js, modules/predictions, modules/leaderboard and components/predictionPanel. Run opening, contract and browser tests. | Passed boundary pairs, stale and duplicate rejection, opening wide and no-ball, partial settlement, voids and live rankings. Repeat through a hosted rollover. |
| M5 · Fan Chat | modules/chat, ai/moderation.js, hooks/useChat.js, components/fanChat. Run room, availability, cluster, provider and mixed checks. | Two-way real moderation passed. Separate controlled tests cover quota, failover, no leaks, 65 missed posts, 5/10s and manual retry. Hosted capacity and broader moderation quality require validation. |
| M6 · AI | ai/commentary.js, questionScope.js, questionIntent.js, modules/ask, jobs/worker.js. Run scope and mixed tests plus integration/answers.test.js. | Real AI with constrained wording and recorded stats. Recheck unfamiliar questions and sustained host capacity. |
| M7 · Product | components, pages, hooks, CSS Modules, frontend/tests. Run Playwright. | Chromium checks at 320, 375, 390, 768, 1024 and 1440 px, landscape, keyboard, errors and offline recovery passed. Check Safari and an actual screen reader. |
| G1 · Multi-instance | realtime/redisBus.js, outbox.js, scripts/cluster.js under backend. Run cluster and dual-URL load. | Passed local Redis wake-ups, restart and recovery. Test deployed routing and failure recovery. |
| G2 · Innings summary | ai/highlights.js, jobs/worker.js, components/scorecard. Play through a chase and inspect Previous. | Two real summaries with exactly three distinct stored and rendered facts. Verify resources on host. |
| Wicket push | modules/notifications, services/push.js, sw.js. Run contract tests and the physical checklist. | Endpoint validation and expired device cleanup passed with simulated transport. Real VAPID delivery unverified. |
| Offline PWA | sw.js, public/manifest.webmanifest in frontend, hooks/useMatchSocket.js. Load, disconnect, reload and reconnect. | Chromium offline scorecard and recovery passed. Physical installation still unverified. |
| Voice Ask | hooks/useVoice.js, components/askMatch. Run browser recognition and permission tests. | Simulated transcript, edit and denied permission passed. Real microphone and recognition service unverified. |

See [deployment and device acceptance](DEPLOYMENT.md), [architecture walkthrough](ARCHITECTURE.md), [fan steps](FAN_CHAT.md) and [file-by-file changes](CHANGELOG.md). No public deployment, private cloud account or physical push subscription was used.
