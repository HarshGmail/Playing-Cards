# Live games: engine contract

Live ("online") play runs a game on the server: the app shuffles, deals, enforces the rules and
scores each round. This file is the contract a live game plugs into. Least Showdown is the
reference implementation; its rules are in `docs/LEAST_SHOWDOWN.md` and its engine details in
`docs/ONLINE_PLAY.md`.

## Layout

| Piece | File |
| --- | --- |
| Engine contract types (pure) | `src/lib/live/engine.ts` |
| Game keys, options, `registeredLiveGameKeys()` (pure, client-safe) | `src/lib/live/gameKeys.ts` |
| Coach and demo state helpers (pure) | `src/lib/live/demo.ts` |
| Shared service: deal, play, cancel, demo, poll (server) | `src/lib/live/service.ts` |
| Generic action dispatch (server) | `src/lib/live/actions.ts` |
| Server registry: key to engine and store (server only) | `src/lib/live/registry.ts` |
| Client registry: key to table component (client only) | `src/lib/live/clientRegistry.ts` |
| Props every table component receives (types) | `src/lib/live/tableProps.ts` |
| Action zod schema | `src/lib/schemas/live.ts` |
| Route | `src/app/api/matches/[id]/live/route.ts` |
| Collection (`liveGames`, shared by new engines) | `src/lib/db/collections.ts`, `getLiveGames()` |
| Client hooks | `src/lib/queries/liveGame.ts` |
| Table host | `src/components/match/live/LiveGameTable.tsx` |
| Demo UI | `src/components/match/live/DemoOffer.tsx`, `DemoCoach.tsx` |
| Least Showdown (reference) | `src/lib/live/leastShowdown/` (`engine.ts`, `options.ts`, `demoScenario.ts`) |

Game-specific code goes in `src/lib/live/<game>/` (engine, options, demo scenario, rule helpers)
and its table UI in `src/components/match/live/<game>/`. Tests sit next to the file they test.

Server files (`registry.ts`, `service.ts`, `actions.ts`, anything importing `lib/db`) must never be
imported from a client component. The client registry imports table components only; the pure
`gameKeys.ts` is the one shared place that client code reads keys and options from.

## The engine

```ts
interface LiveGameEngine<TTable, TAction, TView> {
  readonly key: LiveGameKey;
  readonly options: readonly LiveGameOptionKey[];
  readonly actionSchema: ZodType<TAction, ZodTypeDef, unknown>;
  startRound(input: LiveRoundStart): TTable;
  applyAction(table: TTable, playerId: string, action: TAction, randomBelow: RandomBelow): TTable;
  viewForPlayer(table: TTable, viewerId: string | null): TView;
  isRoundOver(table: TTable): boolean;
  roundScores(table: TTable): LiveRoundScores | null;
  activeCoachTriggers?(table: TTable): LiveCoachTrigger[];
  demoScenario?(playerIds: string[]): LiveDemoScenario | null;
  candidateActions?(table: TTable, viewerId: string): TAction[];
}
```

`candidateActions` lists the moves a seated viewer might make, as a superset of the legal ones. It is
bounded at 200 candidates and needs no legality check of its own. `legalActionsFor` (in
`lib/live/legalActions.ts`) dry-runs each candidate through `applyAction` on a clone of the table and
keeps the ones that do not throw, so the same rules decide what is legal in the app and over MCP. The
MCP `live_legal_actions` and `live_act` tools use it. Least Showdown and the UNO core (classic, and any
variant built with `createUnoEngine`) provide it. Engines without it expose no legal moves to MCP.

- `key` is the rating game key (`ratingGameFor(...).key` in `lib/games/catalog.ts`), so a named
  variant needs an entry in `NAMED_VARIANTS` whose key matches. Least Showdown is
  `'least-showdown'`; Least Count is `'least-count'`.
- `options` lists the per-game settings the create and settings screens show. Today the only
  option is `'deckCount'`. Its value is read from `match.deckCount` through `deckCountOf`. An
  engine without `'deckCount'` plays with one deck.
- `startRound({ round, dealNumber, decks, seats, randomBelow, deckOrder? })` builds the table.
  `randomBelow` is the injected secure source (`secureRandomBelow` in production). When
  `deckOrder` is given, it is used verbatim and nothing is shuffled. Only demo rounds pass it.
  `seats` are the active players in seat order; `round` is the match round the deal scores into.
  Throw `IllegalLiveActionError` (code and message) when the deal is impossible.
- `applyAction` applies one already-validated move. Throw `IllegalLiveActionError(code, message)`
  for an illegal move (wrong turn, card not in hand, ...). The service turns it into a `409` with
  the same code.
- `actionSchema` validates the `move` field of `play` requests before the engine sees it. A bad
  move is a `400 INVALID_MOVE`.
- `roundScores(table)` returns `null` while the round is live and `{ enteredBy, entries }` once it
  is over. `entries` is `{ playerId, value, wrongShow? }` for every seat. The service records this
  through the shared round pipeline (`persistRoundScores`), once, unless the round is a demo.
- `activeCoachTriggers(table)` lists the triggers that hold right now (see Demo rounds).

`IllegalLiveActionError` is in `engine.ts`. Engines must not import Mongo, Next or React.

## View privacy

`viewForPlayer(table, viewerId)` is the only table data a client receives.

- A seated player gets their own hand and public state.
- A spectator, or any viewer not seated, passes `null`. They get no hand and no `canX` flags that
  imply one. Use `null` and never a made-up id. A designated spectator instead gets the spectator
  view (see Spectator view below).
- Never send the shuffled deck, the closed pile order, or another player's hand while the round is
  live, except in the spectator view, which a designated spectator gets only when the match allows
  it (see Spectator view below). Reveal hands only in the round-over
  view, where revealing is the point.
- Coach cards are filtered per viewer by the service, so a step with `forPlayer` reaches only that
  player.

## Spectator view

Spectators see hands only when the match allows it. A designated spectator, a user in the match's
`spectators` list, gets the spectator view when the match's `spectatorsSeeHands` setting is on. It is
off by default, and only the creator can change it, through `PATCH /api/matches/[id]/settings`. The
setting is off for everyone else, and it changes nothing for the players.

- Who gets it: `chooseViewKind` in `src/lib/live/spectatorView.ts` gives the spectator view only when
  `isDesignatedSpectator(match, userId)` (`src/lib/domain/matchAccess.ts`) and `spectatorsSeeHands` are
  both true. Everyone else gets `viewForPlayer` as before. The creator gets it only if they are also
  listed as a spectator. A seated player who is also listed gets it too, and cannot act (see below).
- Everyone sees the setting: every live view carries `spectatorsSeeHands` at the top level, next to
  `version` and `phase`, so every client at the table can say that spectators can see every hand.
- Turning it on or off: a settings save that sets the flag also moves the live table's version
  (`refreshLiveTableVersion` in `src/lib/live/refreshTable.ts`), so the next poll from every viewer
  returns the new view, even when the table has not moved.
- What they get: `engine.viewForSpectator(table)`, which is `viewForPlayer(table, null)` plus two
  spectator-only fields:
  - `allHands`, a map from each seat to its hand as compact codes, the same codes a seat sees for its
    own hand. For UNO Flip, `allHands` holds the active face, and `seats[].visibleFaces` keeps the
    inactive faces that every seat already sees.
  - `upcomingCards`, the next `UPCOMING_DECK_CARDS` (5) cards of the closed deck, as compact codes, in
    the order they will be drawn. For UNO Flip these are active faces.
  For UNO Liar's, `openFaceDown` is `{ claimedCode, actualCode }` for a face-down open card, and `null`
  when the open card is face up. `openCard` still shows the claim, so the claim and the real card
  stay apart.
- What stays hidden: the rest of the closed deck, in order and in content. Only its count appears.
  Players never get `allHands`, `upcomingCards` or `openFaceDown`. For Flip, the draw-pile top that
  every seat already sees stays as it is.
- No action: the spectator's view grants no `canX` flags, and `playLiveMove` refuses a designated
  spectator with `403 FORBIDDEN` before the engine runs. That covers the `/live` and `/online`
  routes and MCP `live_act`. Engines also refuse a viewer who is not seated.
- Polling: the spectator view uses the same `?v=` check. An unchanged version answers
  `{ unchanged: true }`, and a moved version sends the full view for that viewer.
- Limit: adding or removing a spectator does not move the table version. The change reaches a
  spectator who is already polling on the next table change or page load.
- Access: the access check does not change. A viewer who may not watch the match still gets the same
  not-found or forbidden answer. Only a viewer who passes it gets a spectator view.
- Supported: Least Showdown, Least Count, and every UNO variant (classic, No Mercy, Liar's, Flip).

## Shared document and route

Every live match is one document in `liveGames` (or a game's existing collection, see Stores), keyed
by the match id:

| Field | Meaning |
| --- | --- |
| `_id`, `matchId`, `gameKey` | The match and its game |
| `version` | Bumped by every write. Every compare-and-swap keys off it. |
| `dealCount` | Deals ever made, also the basis of `clientRoundId` |
| `table` | The engine's table, or `null` while idle. Opaque to the service. |
| `roundRecorded` | Whether the finished round went through the round pipeline |
| `demo` | `{ round, skipped, steps, dismissedCoachIds }`. `round: true` marks a demo round. |

Route `/api/matches/[id]/live`:

- `GET ?v=<version>` answers at once, the same plain polling as `/online`: clients poll about once a
  second, and the server never holds the request. Without `v` it returns the full view. Responses are
  `{ unchanged: true, version }` or `{ unchanged: false, game }`. A `wait` parameter is accepted and ignored.
- `POST` with `{ action, version, ... }`:

| `action` | Who | Extra fields |
| --- | --- | --- |
| `deal` | host | |
| `cancel` | host, while playing | |
| `start-demo` | host, before the first deal | |
| `skip-demo` | host, before the first deal | |
| `end-demo` | host, during a demo | |
| `dismiss-coach` | any participant | `stepId` |
| `play` | the player on turn | `move` (validated by `actionSchema`) |

Responses are `{ game }`, the same view as a poll. Errors use the standard `error()` response
(`{ error, code }`), with the status and code from `MatchServiceError`. A stale `version` is
`409 STALE_TABLE`.

The store for a match is picked by `liveStoreForMatch(matchId)` from the match's game key. A match
whose game has no store is `409 NOT_ONLINE`.

The view a client gets:

```ts
interface LiveGameView<TView> {
  version: number;
  phase: 'idle' | 'playing' | 'revealed';
  roundRecorded: boolean;
  table: TView | null;
  demo: { offered: boolean; round: boolean; coach: LiveCoachCardView | null };
}
```

## Stores

`registry.ts` maps each key to a `LiveGameStore`:

```ts
interface LiveGameStore {
  engine: AnyLiveGameEngine;
  collection: () => Promise<Collection<LiveGameDoc>>;
  onRoundEnded?: (round: { matchId; table; outcome: 'ended' | 'cancelled'; now }) => Promise<void>;
}
```

A new game uses `collection: getLiveGames` (the `liveGames` collection). Least Showdown keeps
`getOnlineShowdownGames` so games already in progress keep working, and uses `onRoundEnded` to
save its round history.

## Demo rounds

Before the first deal of a live match (no table, `dealCount` 0, not skipped, and the engine has
`demoScenario`), the host sees "New to {game}? Play a demo round first" with Start demo and Skip.

- Start demo deals `demoScenario(playerIds).deckOrder` with `startRound` and stores
  `demo.round = true` with the coach steps. The players then play a normal round.
- Demo rounds are never recorded: the service skips `persistRoundScores`, the `onRoundEnded`
  hook (so no round history), and the round-recording retry. Nothing counts toward standings,
  stats, notifications or records. `roundNeedsRecording` in `demo.ts` holds this rule and is tested.
- A player who is not the host can "Leave demo", which hides the coach card on their own screen.
  The host can "End demo" for everyone. Ending or cancelling a demo clears the table and writes
  nothing else.
- After a demo's Show, the host gets the normal deal button. The next real deal clears `demo`.
- Skip records `demo.skipped` so the offer never comes back.

### Demo scenario format

```ts
interface LiveDemoScenario {
  decks: number;
  deckOrder: readonly string[];
  coachSteps: LiveCoachStep[];
}

interface LiveCoachStep {
  id: string;
  trigger: 'start' | `turn-of:${number}` | `after-action:${string}` | `event:${string}`;
  title: string;
  body: string;
  forPlayer?: string;
}
```

- `deckOrder` is the full shoe in deal order. The engine deals it as it would a shuffled deck, so
  the first cards go to the first seat, then the next seat, round-robin. Put each player's scripted
  hand in the first `handSize × players` cards in that interleaved order, then the rest.
- `coachSteps` is an ordered list. The engine reports the triggers that hold now through
  `activeCoachTriggers`. Each step has a trigger and shows when that trigger is in the list. The
  first undismissed, visible step is the card on screen. Steps are not forced in order: a later
  step can show when its trigger fires before an earlier step's trigger.
- `forPlayer` (a player id) limits a card to that player. Others skip it.

Example, from Least Showdown (`src/lib/live/leastShowdown/demoScenario.ts`). Two players, the
first player holds a Jack, the second a sequence:

```ts
const SCRIPTED_HANDS = [
  ['JS', '7H', '4D', '8C', '2S', 'QH', '3C'].map(cardCode),
  ['JD', 'QD', 'KD', '7S', '9H', '5C', '6S'].map(cardCode),
];
const DEMO_JOKER = cardCode('TH');
const DEMO_FIRST_OPEN = cardCode('4S');

{ id: 'your-turn', trigger: 'turn-of:0', forPlayer: playerIds[0], title: 'Your turn',
  body: 'Put one card down, then take the open card or draw from the deck. Try the J♠: a Jack skips the next player.' }
```

The deck interleaves the two hands, then the joker, the first open card and the rest of the
shoe. A test checks the deck holds every card exactly once for two to seven players.

## Adding a game, step by step

1. Write the rules doc `docs/<GAME>.md`, and add a `NAMED_VARIANTS` entry in `lib/games/catalog.ts`
   with the same key the engine will use.
2. Create `src/lib/live/<game>/options.ts` (the options list) and `engine.ts` (the engine, pure).
   Add `demoScenario` and `activeCoachTriggers` if the game has a demo.
3. Add the key to `LIVE_GAME_KEYS` and an options entry in `LIVE_GAME_OPTIONS` in
   `src/lib/live/gameKeys.ts`. Typecheck fails until the registries cover the key.
4. Add the store to `SERVER_LIVE_GAMES` in `src/lib/live/registry.ts` with
   `collection: getLiveGames`.
5. Add the table component to `CLIENT_LIVE_TABLES` in `src/lib/live/clientRegistry.ts`. Build the
   component under `src/components/match/live/<game>/`. It takes `LiveTableProps` and uses:
   - `useLiveGameQuery<View>(matchId, matchActive)`, which polls the generic `/live` route,
   - `useLiveActionMutation<View, LiveActionInput>(matchId)`, sending `{ action: 'play', version, move }`
     for moves and the lifecycle actions for deal and cancel,
   - `DemoOffer` and `DemoCoach` from `components/match/live`, wired to `start-demo`, `skip-demo`,
     `end-demo` and `dismiss-coach`.
6. Write tests: the engine (legal and illegal moves, `roundScores` null while live), the demo
   scenario (full deck, scripted hands), and the coach triggers. `registry.test.ts` and
   `playMode.test.ts` check registration.

The new game is then offered "Play online" automatically, because `supportsOnlinePlay` reads the
registry. The create and settings screens show its options from `liveOptionsForGame`.

Today the client hooks take their endpoint from `liveEndpointFor(matchId)` (the generic `/live`
route). Least Showdown passes `onlineEndpointFor(matchId)` (its legacy `/online` route, kept so
clients from before a deploy keep working).

## Rules for contributors

- No code comments in new or edited code. Name things instead: a named constant or a small helper
  says what a value means.
- Keep engines pure. Nothing that touches the database, the clock or randomness may live in an
  engine; take randomness through `randomBelow`.
- Keep the offline score tracker and Least Showdown behaviour unchanged. Run
  `npx tsc --noEmit -p .` and `npx vitest run --dir src` before a PR.

## UNO core

Classic UNO (`docs/UNO.md`) is the first UNO game. Its rules live in a reusable core so later
variants (UNO No Mercy, Liar's UNO, UNO Flip) reuse the turn, pile, penalty and view code and
change only their rules.

| Piece | File |
| --- | --- |
| Cards, two-character codes, points | `src/lib/live/uno/core/cards.ts` |
| Table, action, event, view and `UnoVariantRules` types | `src/lib/live/uno/core/types.ts` |
| Matching by colour, number or symbol | `src/lib/live/uno/core/matching.ts` |
| Draw pile, reshuffle (keeps the open card) | `src/lib/live/uno/core/piles.ts` |
| Seat order, direction, table helpers | `src/lib/live/uno/core/table.ts` |
| Opening card and deal | `src/lib/live/uno/core/start.ts` |
| Play, draw, pass, challenge, Caught, colour choice | `src/lib/live/uno/core/actions.ts` |
| Per-viewer view (hands stay private) | `src/lib/live/uno/core/view.ts` |
| Zod action schema | `src/lib/live/uno/core/schema.ts` |
| Engine factory `createUnoEngine(rules)` | `src/lib/live/uno/core/engine.ts` |
| Classic rules, deck, demo, engine | `src/lib/live/uno/classic/` |
| Table UI and card art | `src/components/match/live/uno/` |
| Liar's UNO: face-down claims, challenge window, Wild Liar's Challenge | `src/lib/live/uno/liars/` and `src/components/match/live/uno/liars/` |

Liar's UNO (`docs/LIARS_UNO.md`) does not use `createUnoEngine`. Its face-down claims and challenge
window do not fit the core's single-penalty model, so it has its own action resolver and view. It
reuses the core's cards, matching, piles, table helpers, dealing shape, view types and table UI, and
it keeps every face-down identity out of the view.

Card codes are two characters: a colour letter (`R`, `Y`, `G`, `B`; Dark Side `P` pink, `T` teal,
`O` orange, `U` purple) then a digit or a symbol (`D` Draw Two, `R` Reverse, `S` Skip, and for
UNO Flip `I` Draw One, `V` Draw Five, `E` Skip Everyone, `F` Flip), so `R7`, `BD`, `GS`. Wilds have no
colour: `W`, `W4`, and for UNO Flip `W2` (Wild Draw Two) and `WD` (Wild Draw Color).

Two-sided games (UNO Flip) store each physical card as `<light>/<dark>` in hands and piles. The
table's `side` (`light` or `dark`, absent means light) picks the face in play (`faces.ts`). Views
only ever send the active face of the viewer's own cards, and the inactive face of everyone else's.
A stored two-sided code must never reach a client.

### How a variant plugs in

```ts
interface UnoVariantRules {
  readonly key: LiveGameKey;
  readonly options: readonly LiveGameOptionKey[];
  readonly handSize: number;
  buildDeck(): string[];
  isLegalPlay(card: UnoCard, context: UnoPlayContext): boolean;
  penaltyFor(card: UnoCard): UnoDrawPenalty | null;
  isOut(hand: readonly string[]): boolean;
  canOpenWith(card: UnoCard): boolean;
  scoreHand(cards: readonly UnoCard[], side: UnoSide): number;
  demoScenario(playerIds: string[]): LiveDemoScenario | null;
}

interface UnoDrawPenalty {
  amount: number;
  challengeable: boolean;
  stackable: boolean;
  drawsUntilColour?: boolean;
}
```

- Two-sided variants pass their own view to `createUnoEngine`'s engine (see `flip/engine.ts`), which
  adds the seat's visible faces and the draw pile's visible top card.
- `canOpenWith` says which card may be turned up as the first open card; a blocked card goes back
  into the deck at a random place. `scoreHand` gives a hand's round points for the side in play.
- `drawsUntilColour` penalties (Wild Draw Color) draw until the chosen colour, then the target loses
  the turn. A challenge that goes innocent draws the penalty plus 2 more.
- A variant whose turn flow differs (UNO No Mercy: draw until playable, swap targets, roulette,
  elimination) builds its engine in `uno/<variant>/engine.ts` with its own action runner. It reuses
  the core cards, matching, seat helpers, `coachTriggersOf` and the view types, and does not call
  `applyUnoAction`.
- Deck composition: `buildDeck` returns the codes. Classic builds 108 in `classic/deck.ts`.
- Legality shown to the player: `isLegalPlay` decides which cards are highlighted and which
  draws are playable. Classic forbids a Wild Draw Four while the player holds the open colour.
- Draw rules: `penaltyFor` says how many cards a card forces on the next player, whether it can be
  challenged and whether another card of the same kind can stack on it. A variant such as No
  Mercy adds Draw Six or Draw Ten here, with no engine change.
- Win condition: `isOut` decides when a round ends.
- Demo: `demoScenario` returns a fixed deck and coach steps (see Demo rounds above). The classic
  script is in `classic/demoScenario.ts` and its test replays it move by move.
- Extra actions or effects: add a member to the `UnoAction` union and a case to `runAction` in
  `core/actions.ts`, and add the matching zod branch in `core/schema.ts`. Effects (`UnoEffect`)
  are what coach triggers and toasts read, so add one per moment a coach step should explain.

To add a variant: create `src/lib/live/uno/<variant>/` with `rules.ts`, `options.ts`, `demoScenario.ts`
and `engine.ts` (`createUnoEngine(rules)`). Then add its key to `LIVE_GAME_KEYS`, its options to
`LIVE_GAME_OPTIONS`, a store in `SERVER_LIVE_GAMES` (`collection: getLiveGames`) and a table in
`CLIENT_LIVE_TABLES`. The table reuses `UnoCardFace`, `UnoCardBack`, `UnoHand`, `UnoPiles` and
`UnoActionBar`.

### Rule decisions in the core

- A Wild Draw Four is accepted even when the player holds the open colour. The challenge decides:
  the view and the highlight follow `isLegalPlay`, so a bluff needs a deliberate tap.
- Stacking is opt-in. Classic Draw Two is not stackable (`stackable: false` in `classic/rules.ts`).
  A variant that sets `stackable: true` on a penalty lets the same kind of card pile on it, and the
  penalty accumulates. Penalties never stack on a Wild Draw Four.
- A challenge is made by the player facing the penalty. Guilty (the player held the open colour
  when they played the card) makes the player who played it draw the penalty, and the challenger
  plays on. Innocent makes the challenger draw the penalty plus two and lose the turn.
- Going out with a penalty card makes the next player draw straight away. There is no challenge,
  because the empty hand leaves nothing to check.
- Reverse with two players works like a Skip.
- Opening card: a Draw Two makes the first player draw two and miss a turn; a Reverse starts with the
  dealer (last seat) and reverses direction; a Skip passes the first turn to the second seat; a Wild
  makes the first player choose a colour (`choose-colour`); a Wild Draw Four goes back into the deck
  at a random place and the next card is turned up.
- Drawing: a playable drawn card may be played or passed, and no other card may be played. An
  unplayable drawn card ends the turn at once. One draw per turn.
- UNO: the `uno` flag on a play is accepted only when the play leaves one card. Playing down to one
  card without the flag opens a Caught window for the other players. The window closes at the next
  action of any kind. A successful Caught makes the offender draw 2 and the turn carries on.
- Scoring: the round records 0 for the player who went out and the points left in each other hand
  (number face value, action cards 20, wilds 50). UNO Flip scores by the side the round ends on
  (see `docs/UNO_FLIP.md`).
- Reshuffle: when the draw pile is empty, the discard pile except its top card is shuffled with the
  injected `randomBelow` and becomes the draw pile.
- Views: a player sees their own hand, the drawn card only to the player who drew it, and card counts
  for everyone else. Hands are revealed only once the round is over. The draw pile is never sent,
  only its size.
