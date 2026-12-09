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
}
```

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
  imply one. Use `null` and never a made-up id.
- Never send the shuffled deck, the closed pile order, or another player's hand while the round is
  live. Reveal hands only in the round-over view, where revealing is the point.
- Coach cards are filtered per viewer by the service, so a step with `forPlayer` reaches only that
  player.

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

- `GET ?v=<version>&wait=1` long-polls for a change, the same mechanism as `/online`. Without `v`
  it returns the full view. Responses are `{ unchanged: true, version }` or `{ unchanged: false, game }`.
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
