# Fan Chat · shared room and troubleshooting

## Try two accounts in two minutes

1. Start the inference servers and app using [MAC.md](MAC.md). Open [the demo room](http://localhost:5173/matches/demo/chat).
2. In a normal browser profile choose **Sign in to chat** and **Create account**. Register a fan. In a **different profile** or a private window register another fan with a different email. Two normal tabs in the same profile share a refresh cookie.
3. Send “Great catch!” from A. Verify one copy in both windows under A’s display name. Reply “Kya batting kar raha hai bhai!” from B. A should see B’s name. A third signed-out browser can read both messages but cannot post. Admin accounts have their own role. Use fan accounts for posting.
4. Reload B, then temporarily take B offline. Send from A, reconnect B and watch history catch up. Messages share the demo room across innings and games. A different match ID has its own conversation. No direct messaging is required.
5. Check the room while commentary is still updating and open Ask in another tab. Use the full mixed test for repeatable checks. With real moderation allow a few seconds for decisions. The one-second scoring target measures delivery fan-out separately.

## What the server guarantees

A bearer token supplies identity and role. POST accepts text and an optional UUID clientId. New text is normalized and trimmed, then validated at 1–400 JavaScript string units. React renders it as text. The rolling five-attempt allowance is per account and shared across instances. Rejected or unavailable attempts can still consume a slot. An already committed retry returns its original message. Simultaneous same-process submissions with the same clientId and text share a promise. A unique database index plus a publish-time check protects against duplicate public messages across gateways.

A local screen rejects obvious abuse. Every other new post requires a valid allow decision from an authorized model. A block is final. The model runs outside the room transaction. Only an approval reaches PostgreSQL, where the post and outbox entry commit together. A match-specific Redis signal wakes other instances. The durable log catches missed signals. History pages hold up to 60 messages. The UI merges HTTP responses, socket events and catch-up by message ID and keeps a separate confirmed-history cursor. A network interruption after sending may lose the acknowledgement. Use Retry with the unchanged draft.

| Result | What to do |
|---|---|
| 201 | Saved. A server acknowledgement or matching event confirms the post. |
| 400 or 409 | Use visible text under the limit. A request ID cannot refer to two different messages. |
| 401 or 403 | Sign in again as a fan. |
| 422 | The content was blocked. Rephrase respectfully. No public post exists. |
| 429 RATE_LIMIT | Your account used all five attempts in the last ten seconds. Wait for the countdown. |
| 503 MODERATION_OFFLINE | No model could approve. Keep the draft, wait for a known cooldown or service recovery, then explicitly retry. No background post will be made. |
| Unknown delivery or disconnected | Reconnect and check the room. Retry the unchanged message to reuse its ID. |

## Why the first post can fail

One fan may have no previous attempts while the provider has already seen hundreds of background requests from the simulator. With a shared 10 requests/minute allowance, two-second commentary alone can use the budget in about 20 seconds. A provider 429 means the service is throttled. Switching API keys in the same account may have no effect.

Use the [dual local setup](MAC.md) to remove hosted quota dependence. The [provider guide](GROQ-CHAT.md) explains backup authorization. Run doctor, then the real quick-chat probe from the same environment as your server. Check model access, URL, keys and whether the account supports JSON output. Check the admin status for cooldown, recent moderation success and queue depth. Never publish your credentials in screenshots.

## Reproduce the checks

From the root with separate test infrastructure, follow [TESTING.md](TESTING.md). The integration suite checks 422, 429, 503, first-message isolation, backup and recovery. Playwright checks two profiles, a guest, drafts, 65 missed messages, unauthenticated behavior, scrolling and retained messages. The cluster test checks two gateways and restart. The provider test uses real moderation alone. The mixed test adds real commentary, questions, highlights and the simulator. Fifty connected readers do not measure fifty simultaneous model decisions.
