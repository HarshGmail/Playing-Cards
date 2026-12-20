# Realtime updates (WebSocket)

Players see rounds, live-game moves, online-showdown turns, roster changes and notifications as
they happen, instead of waiting for the next poll. The socket carries **invalidation signals
only**: a frame names a match or the signed-in user and lists which topics changed. The browser
then refetches through the normal authenticated API, so hidden hands, decks and private data never
travel over the socket.

## Where the code lives

| Piece | File |
| --- | --- |
| Frames, topics, room keys, zod parsing (pure, client-safe) | `src/lib/realtime/protocol.ts` |
| Reconnect backoff, poll interval, hidden-tab limits (pure) | `src/lib/realtime/policy.ts` |
| Bus: `publishMatchChange`, `publishUserChange` (server) | `src/lib/realtime/bus.ts` |
| Topic to React Query invalidation (pure) | `src/lib/realtime/topics.ts` |
| Room registry (pure) | `src/lib/realtime/rooms.ts` |
| Subscribe authorization | `src/lib/realtime/subscriptionAccess.ts` |
| Upgrade auth, subscriptions, broadcast, keepalive (Node) | `src/lib/realtime/server.ts` |
| Entry point that attaches the server | `server.mjs` (repo root) |
| Browser socket: one per tab, reconnect, visibility | `src/lib/realtime/socketClient.ts` |
| Connection state store: `useRealtimeConnected()` | `src/lib/realtime/connectionStore.ts` |
| Hooks mounted in the layout and the match page | `src/lib/realtime/useRealtime.ts` |

## Connection and authentication

- The client opens `wss://<host>/ws` (`ws://` on http). `server.mjs` sends every upgrade on `/ws`
  to `attachRealtimeServer`; every other upgrade goes to Next's own handler
  (`app.getUpgradeHandler()`), so dev HMR keeps working.
- Auth is the same `auth` cookie JWT the API reads (`verifyJwt`). No cookie, or a token that does
  not verify, gets `401` before the socket is upgraded.
- The `Origin` header, when present, must match `Host`. A cross-site page cannot open the socket
  with the user's cookie. Requests with no `Origin` (non-browser clients) rely on the cookie.
- Keepalive: the server pings every 25 s and terminates a socket that did not pong since the last
  ping. Cloudflare closes idle sockets after about 100 s.

## Frames

Client to server (anything else is ignored):

```json
{ "type": "subscribe", "matchId": "<24-hex id>" }
{ "type": "subscribe", "channel": "me" }
{ "type": "unsubscribe", "matchId": "<24-hex id>" }
{ "type": "unsubscribe", "channel": "me" }
```

Server to client:

```json
{ "type": "changed", "matchId": "<id>", "topics": ["rounds", "live"] }
{ "type": "changed", "channel": "me", "topics": ["notifications", "invites"] }
```

- Match topics: `rounds`, `match`, `live`, `online`, `roster`, `records`.
- User topics: `notifications`, `invites`.
- There are no acknowledgements and no game data. A refused subscription is silent; the page
  still gets its normal `403` from the API.

## Who may subscribe

- `me` is always the signed-in user's own channel.
- A match subscription runs `authorizeMatchSubscription`, which calls `loadViewableMatch`, the
  same check `GET /api/matches/[id]` uses: a participant, or a friend of a participant
  (`isVisibleToViewer`). Anyone else is not added to the room.

## Who publishes

| Writer | Topics |
| --- | --- |
| Any round write (`submitRound`, `editRoundScores`, settings re-score), via `onRoundsChanged` | `rounds`, `match`, `records` |
| Match ended, via `onMatchEnded` | `rounds`, `match`, `records` |
| `POST /api/matches/[id]/live` | `live` |
| `POST /api/matches/[id]/online` | `online` |
| Roster add, roster change, spectator add, invite accepted | `roster` |
| Join request created or answered | `roster` |
| `POST /api/matches/[id]/resume` | `match` |
| Play-mode switch; settings save | `match`, `live`, `online` |
| Any notification insert (`notifyMany`) | user `notifications` (and `invites` for invite types) |

Publishing is a no-op when nothing listens, so Vercel is unaffected. A failing listener is logged
and never fails the write that published. Route handlers bundled by Next and `server.mjs` share one
emitter through `globalThis.__playingCardsBus`.

MCP tools call the services directly, so their live, online and play-mode writes do not publish
yet. Clients still see them on the normal poll.

## Client behaviour

- One socket per tab, shared by every hook. Hooks retain a room (`me` in the authed layout,
  `match` on the match page) and release it on unmount. Rooms are re-subscribed after a reconnect.
- Reconnect: exponential backoff from 1 s, capped at 30 s, with jitter (between half and all of the
  ceiling). Reconnecting refetches the mounted rooms once, so changes made while the socket was
  down are not lost.
- Polling: while connected, match, live, online, notification and invite queries poll every 60 s
  (`REALTIME_POLL_INTERVAL_MS`). While disconnected they keep their previous intervals (5 s for the
  match, 1 s for online tables, 20 s for notifications and invites). Read through
  `refetchIntervalWhileConnected`.
- Hidden tabs: after 5 minutes hidden (`HIDDEN_DISCONNECT_MS`) the socket is closed. Showing the
  page again reconnects.
- A frame invalidates queries with `invalidationsForServerFrame`; the mapping is in `topics.ts`.

## Deployment

- `server.mjs` runs as `node --import tsx server.mjs`, the same command the container uses. It
  imports the TypeScript realtime modules directly, which is why `tsx` is a runtime dependency and
  `src/` is copied into the runtime image.
- `npm start` runs `next start`, which does not attach `/ws`. Use `node server.mjs` where realtime
  matters. On Vercel `/ws` does not exist: the socket fails, backs off to 30 s, and the pages keep
  their normal polling.

## Tests

- `bus.test.ts`: publish with and without listeners, unsubscribe, a throwing listener.
- `topics.test.ts`: topic to query key mapping, scoped to the match.
- `subscriptionAccess.test.ts`: subscribe refused for a match the user cannot view.
- `server.test.ts`: real server in-process. No cookie or a forged cookie gets 401, a foreign origin
  gets 403, and a published user change reaches only its own socket.
- `protocol.test.ts`, `policy.test.ts`, `rooms.test.ts`: parsing, backoff, polling, room bookkeeping.
