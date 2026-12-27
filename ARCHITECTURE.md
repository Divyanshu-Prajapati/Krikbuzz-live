# Architecture and walkthrough

## The path of a delivery

~~~text
   periodic due check       admin POST
              \                /
               scoring transition
                       |
            PostgreSQL transaction
     match lock, innings, ball, picks, jobs, outbox
                       |
                    commit
           +-----------+------------------+
           |                              |
   local event + Redis signal        leased job workers
           |                        AI provider / Web Push
    ordered outbox drain                  |
           |                        validated DB patch
    per-match socket room  <-------- new outbox entry
           |
 raw WS, one connection per browser tab
           |
  React state + public IndexedDB snapshot
~~~

The product uses React, Vite, CSS Modules, Express, pg and ws. PostgreSQL is authoritative. The match's state is a transactionally updated scorecard projection. Deliveries contain immutable scoring facts, a copy of the active innings at that ball and mutable commentary fields. This costs more storage and network bandwidth than pure deltas, but every client can catch up without implementing cricket arithmetic.

## Why duplicate balls and picks cannot win a race

- Every instance checks whether the next tick is due. A transaction-scoped advisory lock suppresses competing scheduled writers. Within the transaction a match row lock serializes automatic deliveries, administrative steps and submissions. PostgreSQL's clock determines the due time. The server schedules another check after the previous one returns. The 200 ms polling ceiling adds some jitter above the two-second target.
- A per-match counter on the locked row assigns seq. PostgreSQL rolls it back if the insert or subsequent writes fail. A unique composite primary key also rejects duplicates. The match ID stays demo. A fresh game increments gameNo without resetting seq.
- A prediction request acquires the same row lock and reads nextPrediction again. A first-ball wide immediately locks that over. The unique key includes the game, innings, over and account. No edit endpoint exists. The UI submits the optional gameNo guard to reject an old tab's submission.
- Scores of 0–5, 6–10 and 11+ have bucket positions 0, 1 and 2. Distance 0 earns 10, distance 1 earns 3, distance 2 earns 0. The settlement SQL updates only unsettled, non-void entries and the leaderboard sums stored results. A retry cannot add points twice. A started partial over is settled on the final delivery. Unstarted future overs in that innings become void. Cumulative ranking spans all cycles for the same match ID, breaking equal points by exact hits then stable user ID.
- The same write transaction appends a durable per-match outbox event. It stores a reference for a ball and a payload for other events. Only after commit does the writer notify local rooms and publish the match-specific Redis wake-up. The room drains by outbox version, ignoring previously sent versions. One drain runs per room per process. A 400 ms scan also picks up events when Redis or the publishing process fails. Reconnecting subscribers immediately scan. Outbox versions are distinct from delivery seq. A missing outbox range closes affected sockets for resync from permanent deliveries.

## Cricket assumptions

Two fictional elevens play repeated T20 games. Mumbai always bats first. The five designated bowlers cycle, so each can bowl at most four overs. The simulator only produces dismissals it models (bowled), single-run wides, no-balls plus optional bat runs, and legal dots, singles, twos, threes, fours or sixes. There are no byes, run-outs, DLS or super overs. No-balls count as balls faced by the striker, wides do not. Neither advances the legal-ball count. A free hit persists through further illegal deliveries. Odd completed runs exchange ends. At the over boundary another exchange cancels an odd-run swap. The display uses quotient and remainder by six, never decimal overs as an input to a rate.

Delivery labels can repeat after an illegal ball. Identify a ball by match and seq, never by its displayed label. Predictions use one-based over numbers. At 7.3 the next target is over 9. At 8.0 it is still over 9 until the next delivery. At the end of innings one the next available target is innings two over 1. During the last over of the chase, or at an early finish, the writer inserts a future games row for the prediction foreign key and advertises that next opening over. No innings exists yet. The final game result and visible game stay unchanged. The first delivery, even a wide, atomically closes that opening choice and emits gameStart. A stale optional gameNo gets 409. The database identity includes match, game, innings, over and user. The final innings remains visible for one tick, then the next state begins. Ties are recorded. A scorecard can open earlier games.

## Interview 1 · How do fans catch up?

A cold page gets a repeatable-read snapshot with a head and recent history. If a valid IndexedDB record exists it can render immediately. The browser asks for since equal to the last applied contiguous sequence.

Imagine a disconnect after 40. On reconnect, replay.js registers the socket in buffering mode before reading a high-water mark of 44. It streams 41–44 in ascending batches of at most 96. If 45 arrives meanwhile, the live dispatcher queues it. Drain drops overlaps, fills any holes from PostgreSQL and switches the socket to live mode without yielding after the empty check. The next visible delivery is 45. Neither commentary nor chat advances the delivery cursor.

The client ignores old deliveries. If it sees 47 after 45, it reconnects from 45. It commits the caught-up card and cursor together to IndexedDB when ready, then saves each live update. It refreshes picks, ranks and commentary after reconnect. Chat uses its own cursor. After the socket is ready, the browser asks for each page after its last confirmed chat ID. Merging by ID removes overlaps with live traffic. A POST response may overtake a socket event, so the response alone never advances the recovery cursor. The API takes a short match lock only after moderation and allocates chat IDs in commit order. Heartbeats detect dead peers. A persistently slow connection has bounded queued data and receives a reconnect close. See backend/src/realtime/{hub,replay}.js and frontend/src/hooks/useMatchSocket.js.

## Interview 2 · How do we prevent invented statistics?

“Who is the top scorer?” becomes an allowlisted top intent. The query reads one consistent PostgreSQL snapshot. The server compares the recorded batting totals across the current game's innings and includes all tied leaders. It renders player names and runs in a fixed sentence with game scope and asOf cursor. The model cannot provide SQL, a total or an answer string. The last-over aggregate is explicitly bounded by the snapshot's seq. A missing innings, an unknown player, “Who will win?” or an injection request produces a refusal. Ambiguous language can still be misclassified, so answer scope is visible.

A commentary job receives only the delivery facts and permitted sentence fragments. The model selects an opening and an ending. The backend validates both indices and combines only those two fragments. The model cannot insert a new score, player or dismissal detail. The initial deterministic fallback appears even if the model is slow. Invalid content never replaces it. Highlights are three distinct model-selected indices into factual lines. Chat uses a Unicode-normalized local screen and an independent allow/block decision. Invalid classification fails closed. Moderation, Ask and background work have independent concurrency limits. The API coordinates a shared cooldown across gateways using PostgreSQL. Standalone diagnostics use in-memory coordination. An optional, separately configured match provider isolates commentary, summaries and Ask from the moderation service. The application transmits message or question text to the configured provider. Avoid personal information in these fields.

Jobs are keyed by match, seq and kind. A SKIP LOCKED lease expires after 60 seconds. A stale worker cannot overwrite a newer attempt. Provider requests have a configured deadline. Transient HTTP failures can get one bounded retry. Background work retries on a delayed schedule up to three ordinary attempts. Short quota windows can be rescheduled. Longer quota outages, exhausted retries and missing configuration lead to an explicitly labelled factual fallback. Slot contention has a separate bounded wait. The model never runs while holding the match lock. Jobs store outcomes and elapsed time, and /status shows aggregate coverage. For push, delivery is best effort. Service-worker tags and a stored wicket cursor suppress repeat notifications after retries. Replaying balls never enqueues push.

## Interview 3 · What breaks at 100,000 spectators?

The two-gateway check sampled a 2,413-byte serialized REST delivery. Using that as an approximation for a ball frame, 100,000 × 2,413 bytes / 2 seconds is **120.65 MB/s or 965.2 Mb/s** before TLS framing, chat, commentary and replay. Larger innings cards may cost more. The experiment had 50 clients. It cannot certify the 100,000-client limit.

- First measure outbound bandwidth, RSS per socket, open-file limits, event-loop delay, slow-client queue sizes and p99 latency. Each gateway serializes a ball once per room but must still write to every socket. Separate gateway processes and shard very large rooms across replicas. Preserve a single ordered writer per match.
- Fan chat can exceed the ball traffic by orders of magnitude. Add admission control, batching, separate chat topics and edge quotas. Keep user-specific pending picks private. Materialize leaderboard aggregates as prediction history grows.
- A reconnect storm multiplies read traffic. Cache immutable delivery windows, coalesce identical range reads, use jitter and admission control, and serve compact snapshots. Stream large REST histories and retain an archive strategy that preserves since=0. Consider compact live deltas with versioned snapshots to reduce network costs.
- Redis transports invalidation signals only. Keep durable ordering and replay in PostgreSQL. Monitor subscriber lag, query pool saturation and clock skew. Measure with realistic geographic clients before raising capacity commitments.
- Commentary and summary cost scale with deliveries. Ask and moderation scale with users. Monitor quota, provider latency and fallback rates. Move work to dedicated bounded pools when needed.


## Interview 4 · Why did both fans hit a limit on their first post?

The earlier shared account could spend ten available requests on the first ten balls. A new user can then encounter a service-wide 429 without having posted once. The same quota can apply to every instance, so adding an API server alone does not fix it. The two local llama.cpp processes separate execution slots. The primary moderator never consults the match model on failure. An explicitly authorized secondary can decide if the primary failed to decide. Live scoring and other independent inference continue. A valid block cannot be overridden.

A provider origin or configured non-secret group identifies a row in ai_capacity. Under a short row lock a gateway expires dead slots, checks cooldown, and claims one slot. The HTTP request happens after transaction commit. A lease survives process failure only until expiry. A new provider 429 updates a shared deadline. After it expires a single probe gets through. Admission queues are bounded per process. The shared slots cap in-flight provider requests across replicas. If neither moderator approves, the fan gets 503 and retains the draft. HTTP 429 from the app is the account's own rolling limit.

## Interview 5 · Can a small model invent a number?

The question parser requires the whole normalized sentence to fit a supported grammar. Unknown names, ambiguous abbreviations, impossible selectors and extra qualifiers fail before inference. For example, a last-season request cannot be simplified to a score lookup. A valid model refusal or conflicting intent is final. If the classifier is unavailable or emits invalid JSON, only a complete independent parse can supply a rules answer. Fixed parameterized queries use the captured game, innings and sequence. A test holds the model response open while the next six arrives and still returns the previous four. Novel phrasing can be refused even when a human could understand it.

The local compact commentary call supplies only bowler, batter, outcome and runs. A model chooses one of four bounded style indices for each actual delivery. Code maps that choice to a verified opening and ending appropriate to that delivery. The longer provider mode supplies legal alternatives and requires two valid indices. Both modes restrict variety to keep numbers grounded. They can sound repetitive. An AI job that exhausts its budget is counted separately as fallback. An innings model receives only that innings' candidate facts and must choose exactly three distinct indices. The application joins those facts into the visible highlights and preserves their game and innings identity across rollovers.

## Capacity planning

With 100,000 spectators, even 1% posting once per minute produces about 17 decisions per second. At two seconds per decision that requires roughly 34 concurrent moderation slots before headroom. The single laptop slot is for a demo. Consider per-room sharding, a bounded moderation pool and separate fan-out workers for popular rooms. At 64 KiB of connection-associated memory per peer, 100,000 peers would require about 6.1 GiB even before application caches. Measure real RSS, kernel buffers and file descriptor limits. A 10% reconnect burst needing 20 deliveries each would add about 483 MB of payload at the sample size. Use jitter and cached immutable replay segments. Test from multiple regions before offering a latency target.
