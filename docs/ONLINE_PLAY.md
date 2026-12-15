# Online play (Least Showdown)

Technical reference for the "Play online" mode of Least Showdown, where the app shuffles,
deals and runs every turn instead of players typing in round totals. The game rules are in
`docs/LEAST_SHOWDOWN.md`; this file covers how the online engine enforces them.

## Where the code lives

| Piece | File |
| --- | --- |
| Card codes, shoe, values, jokers | `src/lib/cards/showdownCards.ts` |
| Fisher-Yates (pure, takes an index source) | `src/lib/cards/shuffle.ts` |
| Compact 2-character card notation for storage | `src/lib/cards/compactCards.ts` |
| Round history builder (pure) | `src/lib/domain/onlineShowdownHistory.ts` |
| Round history save, indexes and query | `src/lib/matches/onlineShowdownHistory.ts` |
| Round history API | `src/app/api/matches/[id]/online/rounds/route.ts` (GET) |
| Crypto index source and `secureShuffle` (server only, `node:crypto`) | `src/lib/cards/secureShuffle.ts` |
| Pure engine: deal, turns, sets, specials, show, laps, player view | `src/lib/domain/onlineShowdown.ts` |
| Toast copy for table events | `src/lib/domain/onlineShowdownCopy.ts` |
| DB side: load, compare-and-swap writes, record the round | `src/lib/matches/onlineShowdown.ts` |
| API | `src/app/api/matches/[id]/online/route.ts` (GET poll, POST actions) |
| Zod schemas | `src/lib/schemas/onlineShowdown.ts` |
| Client hooks | `src/lib/queries/onlineShowdown.ts`, keys `matchKeys.online` / `matchKeys.onlineAction` |
| Play mode helpers | `src/lib/games/playMode.ts` (`isOnlinePlay`, `deckCountOf`) |
| UI | `src/components/match/online/` (`OnlineTable` is the entry point) |

Tests sit next to each module (`*.test.ts`).

## Match fields

- `Match.playMode`: `'track'` (default, physical cards) or `'online'`. Only honoured for Least
  Showdown (`isOnlinePlay` checks both), so a match whose game is later changed falls back to
  the score tracker.
- `Match.deckCount`: 1 to `MAX_DECK_COUNT` (4), default 1. Editable in match settings; the next
  deal reads it, a round in play keeps the deck count it was dealt with (`table.decks`).

Both are set on `POST /api/matches` (`playMode`, `deckCount`; dropped unless the game is Least
Showdown) and returned by `GET /api/matches/[id]`. `PATCH /api/matches/[id]/settings` accepts
`deckCount`.

### Switching modes

The match creator can switch a match between online and score-only play while it is active, from
the match settings or with `POST /api/matches/[id]/play-mode` (`playMode`: `'online'` or
`'track'`; MCP `set_play_mode`). Switching to online needs a game that supports it, and rounds
already scored stay as they are, so the round count carries on. Switching to score-only is refused
while a live round is in progress (a table in play, or a revealed round not yet recorded), and the
creator must cancel that round first; nothing is cancelled automatically. Switching only changes
`playMode` (and `deckCount` when going online), never a saved round, score, standing or stat.
Service and rules: `src/lib/matches/playModeService.ts` and `src/lib/domain/playModeSwitch.ts`.

## State model

One document per match in the `onlineShowdownGames` collection, typed as `OnlineShowdownGame`
in `src/lib/db/collections.ts`:

| Field | Meaning |
| --- | --- |
| `_id` | The match id (string). Using it as `_id` makes the first-deal upsert collision-safe without an extra index. |
| `version` | Bumped by every write. The polling contract and every compare-and-swap key off it. |
| `dealCount` | Deals ever made for this match, also used for the idempotent `clientRoundId`. |
| `table` | `ShowdownTable` for the current or just-finished round, or `null` (idle). |
| `roundRecorded` | Whether the revealed round has gone through the round pipeline. |

The phase is derived, not stored: `idle` (no table), `playing` (table, no reveal),
`revealed` (table with `reveal`).

`ShowdownTable` (pure type in `domain/onlineShowdown.ts`) holds: `round` (the match round the
deal scores into), `seats` (seat order), `firstSeat`, `shuffledDeck` (the fixed shuffled order,
kept for audit, never sent), `jokerCard` / `jokerRank`, `hands`, `closedDeck` (index 0 is the
top), `openPile` (last is the top), `topSet` (the most recent put-down, so the client can draw
`A 2 3` with the `3` on top), `turnSeat`, `seatAdvances`, `lap`, `moveCount`, `reshuffles`,
`log` (every event, including private draws), `lapSnapshots` and `reveal`.

### Laps

A lap is one full rotation of the seats. `seatAdvances` counts every seat the turn passes,
including skipped seats, and `lap = 1 + floor(seatAdvances / seats)`. Each time a lap
completes, `lapSnapshots` records every player's hand total and card count at that moment.
The Show reveal carries `lapTotals` (each player's total at every completed lap, then their final
total), which drives the lap chart in `RevealPanel`, and the round history stores the same numbers.
The full `log` is what a later per-lap win % feature needs; nothing reads it yet.

## Shuffle and deal

- Every deal builds a fresh shoe of `decks × 54` cards (`buildShoe`): 52 cards plus two printed
  jokers per deck. Card codes are `<rank><suit>.<deck>` (`TH.1` is the ten of hearts from the
  second deck) and `X1.<deck>` / `X2.<deck>` for printed jokers, so every physical card is
  distinct even with several decks.
- The shoe is shuffled server side with Fisher-Yates driven by `crypto.randomInt`, which is
  uniform with no modulo bias. `Math.random` is never used; tests assert that.
- The shuffled order is final. `dealHands(shuffled, dealOrder)` is a pure function: with N
  players the first `7N` cards go out one at a time round-robin starting with the round's
  first player, card `7N+1` is the open joker, card `7N+2` starts the open pile and the rest is
  the closed deck. For 3 players: cards 1-21 dealt, 22 the joker, 23 the first open card.
- The first player rotates by match round: `firstSeatForRound(round, seats) = (round - 1) mod seats`
  over the seat order (active roster sorted by `order`). A cancelled deal is redealt for the
  same round, so the same player starts.
- When the closed deck runs out and someone draws from it, the top open card stays, the rest of
  the open pile is shuffled (same crypto shuffle) into a new closed deck, and the draw
  continues. The 7♥ pick-two penalty refills the same way.

Tests: `shuffle.test.ts` checks every card is used exactly once (1 and 3 decks), that
Fisher-Yates asks for exactly one index per position, and runs two chi-square tests over the
crypto shuffle (all 24 orderings of a 4-card deck over 48,000 shuffles; card-by-position
frequencies of a 6-card deck over 30,000 shuffles). `onlineShowdown.test.ts` checks the deal
layout, purity, rotation and plays a 400-move random game asserting card conservation.

## Secrecy

`viewForPlayer(snapshot, viewerId)` is the only thing sent to a client. It contains the
viewer's own hand, each seat's card count, whose turn it is, the open joker, the open pile top
set and size, the closed deck count, whether the open card can be picked, whether the viewer
may Show, and the last event with private fields stripped (`drawnCard`, `penaltyCards` become
`penaltyCardCount`). The deck order, the closed deck and other hands are never sent; at a
reveal, `reveal.hands` shows every hand to everyone, which is the point of a Show. Spectators
get no hand.

## Turns, as enforced

Every move is one atomic request: `put-down` carries the cards and the pick (`'open'`,
`'closed'` or `null`). The client stages it in two steps (put down, then pick) but nothing is
sent until the pick is chosen, so a half-finished turn never exists on the server.

- Only the player whose turn it is may act. Show is a separate action and is only allowed at
  the start of that turn, which is any time the turn is theirs because a put-down ends it.
- Legal put-downs (`classifyDiscard`): one card; three Js, Qs or Ks; three consecutive cards of
  one suit (ace low only, no wrap, no printed jokers); an identical pair (same rank and suit
  from two decks, not printed jokers).
- If the put-down matches the open card (`discardMatchesOpenCard`), the pick is optional: `pick: null` ends the
  turn, and a pick of the open card or the closed deck is also accepted. Otherwise a pick is
  required, unless nothing at all can be picked.
- Only the top card of the open pile can be picked; 7♥ never can. Jokers can.
- The put-down's top card drives specials: J skips the next player, 7♥ makes the next player
  take two from the closed deck and skips them. Three Js or a pair of 7♥ still act once.
- `scoreShow`: correct show (strictly lowest) scores 0 for the caller and card totals for the
  rest; otherwise the caller scores total + 50 and is marked `wrongShow`.

## Recording the round

On Show the server writes the reveal first (compare-and-swap), then calls `recordRound` in
`src/lib/matches/service.ts`, the same function the offline `POST /rounds` uses (it was
extracted from `submitRound`, which keeps the creator-only check). Scores land in `scores`
with `wrongShow` on the caller of a wrong show, then `notifyRoundScored` and `onRoundsChanged`
run, so standings, charts, stats, streaks, milestones, records, win chances and notifications
need no special casing. `enteredBy` is the player who called Show.

`clientRoundId` is `online-<matchId>-<dealCount>`, so recording is idempotent. If recording
fails after the reveal, `roundRecorded` stays false and the next deal retries it before
shuffling. Show is refused (`ROSTER_CHANGED`) if the active roster no longer matches the seats,
since the round pipeline needs a score for exactly the active players; the host cancels and
deals again.

## Round history

Every deal is stored permanently in the `onlineShowdownRounds` collection, one document per deal,
so a round can be replayed and per-player analytics can be run later. The table in
`onlineShowdownGames` is still overwritten on each deal; the history is the durable record.

### Compact card notation

Cards are stored as fixed 2-character codes: rank then suit (`9D`, `TS`, `QH`), and `X1` / `X2`
for printed jokers. The deck copy index is dropped, because identical cards from different decks
are interchangeable for replay and analytics. A list of cards is one string of concatenated codes,
so a hand is `"9DTSQHX1..."` and a 54-card deck order is 108 characters. `compactCards.ts` exports
`toCompactCard`, `compactCards`, `expandCompactCards` and `compactCardTotal` (scores a compact hand
with the same rules as `showdownHandTotal`).

### Document shape

`_id` is `${matchId}:${dealNumber}`. Written once per deal, when it ends: by Show (`outcome:
'show'`) or by the host cancelling it (`outcome: 'cancelled'`). The write is an upsert by `_id`
and is awaited after the reveal or cancel is saved; a failure is logged and never fails the move.

| Field | Meaning |
| --- | --- |
| `matchId`, `dealNumber`, `round`, `decks` | Which match and deal; the match round it scores into; deck count |
| `createdAt`, `endedAt` | Both set to the time the deal ended, since the table carries no deal timestamp |
| `outcome` | `'show'` or `'cancelled'` |
| `deckOrder` | The full shuffled shoe in dealt order, compact |
| `jokerCard`, `jokerRank`, `firstOpenCard` | The open joker, its rank, and the first open card |
| `firstPlayerId` | The player who started the round |
| `players[]` | One flat object per seat: `userId`, `seat` (index in seat order), `initialHand` and `initialTotal` (from replaying the deal), `finalHand` and `finalTotal` (at Show; `null` when cancelled), `lapTotals`, `score` (`null` when cancelled), `calledShow` |
| `laps` | Laps completed when the deal ended (`lapSnapshots.length`) |
| `show` | `null` when cancelled, otherwise `{ userId, lap, total, lowestOtherTotal, correct, margin }` |
| `moveCount` | Put-down moves made in the deal |
| `moves` | One compact string per event in log order, every turn of the deal (see Moves below) |

`lapTotals` holds each completed lap's total, and for a show a final entry for the Show. So a
show on lap 3 has `laps: 2` and three entries per player. `margin` is `lowestOtherTotal` minus the
shower's total: positive is a safe show, negative a wrong one.

`players` is an array of flat objects on purpose, so analytics can query `{ 'players.userId': X }`
and `{ 'show.userId': X }` directly.

### Moves

`moves` is the event log as one short string per event, in order. A Show is an event too, so a
deal with 20 put-downs and a Show has 21 entries. The string is read left to right:

| Part | Meaning |
| --- | --- |
| seat | One base-36 character for the actor's seat index (`0`-`9`, then `a`-`z`) |
| down | Compact cards put down, concatenated (`''` for a Show) |
| pick | `o` took the open card, `c` drew from the closed deck, `-` no pick (matched the open card, or nothing to pick up), `*` Show |
| got | Compact card received for `o` or `c`, always stored, even for `o`, so replay never depends on reshuffle randomness. `''` otherwise |
| penalty | Only for a 7 of hearts pick two: `!` then the hit seat's base-36 character then the compact penalty cards. `''` otherwise |

Examples: `1KSc4H` (seat 1 put down KS and drew 4H), `0QHQDo9S` (seat 0 put down QH and QD and
took the open 9S), `27Hc2D!0KS3C` (seat 2 put down 7H, drew 2D, and seat 0 drew KS and 3C), `2*`
(seat 2 showed). No pick mark appears in a card code, and the seat letter is only ever read as the
first character, so the string parses without ambiguity. `encodeMove` and `parseMove` in
`src/lib/domain/onlineShowdownHistory.ts` are the codec.

The full state at each turn is not stored. `replayRound(doc)` derives it on read from
`players[].initialHand` and `firstOpenCard` by replaying `moves`. Each state is
`{ seat, held, open, down, pick, got, kept, total }` with compact strings, where `open` is the top
of the open pile before the move and `total` uses the joker rank. `replayedFinalHands(doc)` returns
each seat's hand at the end, which equals `players[].finalHand` for a Show.

Example query: every move where seat 1 picked up from the open pile, with the round it belongs to.
Seat 1 is the character `1`, so the pattern starts with it and ends at the `o` pick mark.

```js
db.onlineShowdownRounds.aggregate([
  { $unwind: '$moves' },
  { $match: { moves: { $regex: '^1[0-9A-Z]*o' } } },
  { $project: { matchId: 1, dealNumber: 1, move: '$moves' } },
]);
```

### Indexes

Ensured lazily and memoised in `src/lib/matches/onlineShowdownHistory.ts`, the same way the
notification TTL index is ensured:

- `{ matchId: 1, dealNumber: 1 }` (the match's history in deal order)
- `{ 'players.userId': 1, endedAt: -1 }` (a player's rounds, newest first)
- `{ 'show.userId': 1 }` (a player's shows)

### API

`GET /api/matches/[id]/online/rounds` returns `{ rounds }`, the match's history documents sorted by
`dealNumber`. Access uses `loadViewableMatch`, the same check as the poll: participants and their
friends may read it. No UI reads it yet.

### Move quality

`src/lib/domain/moveQuality.ts` analyses a finished round from `replayRound`. It is pure and runs on
read, so nothing is stored. The Laps tab shows it for the selected round and, under "Whole match",
summed over the match's shown rounds.

- Ideal show: the first turn where a seat's hand total is strictly lower than every other seat's
  total at the start of the turn. The ideal winner is the seat with the earliest such turn. Turns
  where a seat could have won by showing and did not count as missed winning shows.
- Expected total of an option: the hand after the put-down, plus the open card's points for a pick
  from the open pile, plus the mean points of the unknown cards for a closed draw. Unknown cards are
  the shoe minus the seat's own hand, the joker, and every card face up so far. Skip and 7 of hearts
  side effects are ignored, and reshuffles are not modelled.
- Regret: the played option's expected total minus the lowest expected total among every legal
  option. A move is a best move when regret is at most 0.5.
- Luck: over closed draws, the actual total after the move minus its expected total. Negative means
  the draw was better than expected. Hindsight best totals use the real card drawn on that turn, and
  are unknown for turns where the seat did not draw from the deck.
- Rounds without `moves` (recorded before the move log existed) are skipped.

## Round odds and luck

Three pure modules, no I/O: `src/lib/domain/roundOdds.ts` (win chance at the deal),
`src/lib/domain/roundLuck.ts` (luck counts from a replayed round) and
`src/lib/domain/roundVerdict.ts` (the result verdict). The odds are a model estimate under a simple
policy, not an exact probability.

- **Win chance (`dealOdds`).** A Monte Carlo over the table at the deal. Each simulation keeps the
  hands, the open joker and the first open card, re-shuffles the closed deck with a seeded
  mulberry32, and plays with the same policy for every seat (`simulatedTurnFor`). The policy is
  noisy on purpose, so the odds are not all 0 or 100:
  - Show: a seat whose total is strictly lowest calls Show with probability
    `1 - SHOW_WAIT_PROBABILITY` (0.7); otherwise it waits one turn and plays on.
  - Play: among the legal options (moveQuality's expected-total logic, unknown cards averaged over
    the shoe minus the seat's hand, the open pile and the joker, with the open card or the deck as
    the pick), one is drawn with softmax weights `exp(-(expected - lowest) / POLICY_TEMPERATURE)`,
    `POLICY_TEMPERATURE` = 3.

  A simulation is won by the seat that makes a correct Show. A simulation that reaches `MAX_TURNS`
  (300) or ends in a forced wrong Show counts for nobody. `SIMULATIONS` is 2000 per deal (about
  110 to 200 ms for four seats). Chance is wins over simulations, one decimal. Expected total is the
  mean final total. The seed is `oddsSeedFor(matchId, dealNumber)` (FNV-1a of the match id mixed with
  the deal number), so the same deal always gives the same numbers.
- **Luck (`roundLuckFromReplay`).** Counted per seat over the replayed put-downs:
  - *Free match received:* the turn ends on a match with no pick, and the matched open card was put
    down by the turn before, by a different seat.
  - *Forced draw:* the seat drew from the closed deck while 7♥ was the open card, so the open card
    could not be picked up and the deck was the only pick. Read literally, "no playable card" would
    also catch voluntary draws; this definition counts only draws the rules force.
  - *Free match missed:* the seat held a card of the open card's rank at the start of its turn and
    its put-down did not match the open card.
- **Verdict (`roundVerdict`).** Checked in this order: `clutch` when the winner is the only seat
  with the lowest chance; `lowest-but-lost` when the only seat with the lowest total at Show is not
  the winner; `against-the-odds` when the winner's chance is below the fair share (100 divided by
  the seat count); otherwise `expected`. A scored round's winner is the seat with the strictly
  lowest total at Show, so `lowest-but-lost` only fires for a winner passed in from elsewhere.

## API and polling contract

`GET /api/matches/[id]/online?v=<version>`

- Without `v`: full view `{ unchanged: false, game }`.
- With `v`: one indexed `findOne({ _id, version: { $ne: v } })`. No change returns
  `{ unchanged: true, version }` without loading the match; it echoes only the number the
  client sent, so it leaks nothing. A change loads the match, checks the viewer may watch it
  (`canWatchMatch`) and returns the new view.
- With `v&wait=1` the request is a long poll: the server checks the viewer may watch the match,
  then holds the request until the table version differs from `v` or 8 seconds pass
  (`LONG_POLL_TIMEOUT_MS`). A timeout answers `unchanged` with the same version; a change
  answers the viewer's new view. A move reaches the other players as soon as it is saved
  instead of on their next one-second tick.
- The wait subscribes to a MongoDB change stream on the match's document
  (`src/lib/matches/onlineTableWatch.ts`) and then reads the stored version, so a write between
  the two is not missed. If the stream cannot open or fails, the wait polls the stored version
  every 250ms (`TABLE_FALLBACK_POLL_MS`) until it changes or the deadline passes
  (`src/lib/matches/onlineTableWait.ts`, `waitForTableChange`). Callers see the same outcome
  either way. While the stream is open the wait also re-reads the stored version every second
  (`TABLE_SAFETY_RECHECK_MS`), so a write that lands before the stream's cursor is ready is
  picked up within a second rather than at the deadline.
- The route sets `maxDuration = 15` so Vercel does not cut an 8-second hold short.
- An idle match has version 0 and no document; a client holding version 0 keeps getting
  `unchanged` until the first deal.

`POST /api/matches/[id]/online` with `{ action, version, ... }`:

| Action | Who | Body |
| --- | --- | --- |
| `deal` | host (creator) | `version` |
| `put-down` | player on turn | `version`, `discard` (1-3 codes), `pick` |
| `show` | player on turn | `version` |
| `cancel` | host, while playing | `version` |
| `start-demo` | host, before the first deal | `version` |
| `skip-demo` | host, before the first deal | `version` |
| `end-demo` | host, during a demo round | `version` |
| `dismiss-coach` | any participant | `version`, `stepId` |

Demo rounds are dealt from a scripted deck and flagged on the document (`demo.round`). They are
never recorded: no scores, no round history, no notifications. The shared demo logic lives in
`src/lib/live/`, see `docs/LIVE_GAMES.md`. `POST /api/matches/[id]/live` accepts the same lifecycle
actions plus `play`, and serves every live game.

Every action loads the document, rejects a `version` that is not current (`409 STALE_TABLE`),
applies the pure engine and writes with `findOneAndReplace({ _id, version })`. A double tap or
two clients racing can't both land: the loser gets `STALE_TABLE` and refetches. Engine
refusals come back as `409` with the engine's code (`NOT_YOUR_TURN`,
`OPEN_NOT_PICKABLE`, ...).

Client (`useOnlineGameQuery`): holds one long poll at a time (`?v=N&wait=1`) and re-listens
150ms after each answer (`ONLINE_RELISTEN_DELAY_MS`); React Query never starts a second fetch
while one is in flight. A failed poll backs off to one second (`ONLINE_RETRY_INTERVAL_MS`) and
retries once (`retry: 1`), so an outage does not turn into a request storm. The cached object
is kept on `unchanged`, an older full response never overwrites a newer one, and the poll
pauses while an action is in flight and stops when the tab is hidden
(`refetchIntervalInBackground: false`) or the match has ended. Navigating away aborts the held
request through the query's abort signal. Actions write their returned view straight into the
cache.

## UI

`OnlineTable` renders opponents (seat order starting after the viewer, card counts, turn
pulse), the felt (closed deck, open pile top set, open joker), the viewer's hand with
selection, and the action bar (Show, Put down, then Take open / Draw from deck). A toast
describes each event (skip, pick two, matches). A new deal plays a cut-and-riffle shuffle and
deals one card at a time to each seat in deal order (`ShuffleDealOverlay`); Show opens
`RevealPanel`, which flips every hand and gives the host the next deal. All motion goes through
`MotionConfig reducedMotion="user"`, and the deal animation is skipped under reduced motion.

On the match page the table replaces the round form. On laptops the standings, showdown stats,
charts and records sit beside the table (`LeaderboardSection besideTable`); on phones the
standings stay below the table and a "Charts & stats" toggle opens the rest, alongside the
existing Scoreboard, Rounds and Roster tabs.

## Decisions on ambiguous rules

- A printed JOKER as the open joker makes only printed jokers wild for that round. Printed
  jokers are always worth 0.
- The first open card has no effect even if it is a J or the 7♥ (nobody put it down), but a 7♥
  there still cannot be picked up.
- "Matching the open card" means any card of a single, identical pair or three of a kind has the
  open card's rank, and a sequence matches only on its lowest card (open 8 with `8-9-10` matches;
  open 9 or 10 does not). A printed joker matches a printed joker.
- After a matching put-down the player may end the turn with no pick, or pick the previous open card (not 7♥) or a closed card as usual.
- Sequences are exactly three cards, ace low only (`A 2 3` yes, `Q K A` no), natural cards only.
  Jokers never stand in for missing cards in a set.
- Three of a kind may use duplicate cards from several decks (`J♦ J♦ J♠`).
- Two printed jokers are not an identical pair.
- 7♥ keeps its power and stays unpickable even when 7s are the joker rank; a J still skips when
  Js are jokers.
- The pick-two penalty is applied automatically when the 7♥ goes down; the victim does nothing.
- If the closed deck and the rest of the open pile are both empty, a closed draw is refused,
  and if the open card can't be picked either, the put-down needs no pick. The penalty draws
  as many as exist.
- A player with no cards left can only Show.
- Seats are the active roster at deal time, ordered by `order`. The host is the match creator.
