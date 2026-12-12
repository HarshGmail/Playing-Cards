# MCP endpoint and data export

Connected AI assistants talk to Playing Cards over the Model Context Protocol. This doc covers the endpoint, the tools, the CSV export and the privacy rules.

## Endpoint and auth

- `POST /api/mcp`, JSON-RPC over streamable HTTP with JSON responses. `GET` and `DELETE` answer 405.
- Send a personal API token as `Authorization: Bearer pc_...`. The token resolves to one user, and every tool runs as that user. A missing or malformed token gets 401.
- Route: `src/app/api/mcp/route.ts`. Server and tool registry: `src/lib/mcp/server.ts`, `src/lib/mcp/tools.ts`.

## Tools

| Tool | What it does |
| --- | --- |
| `list_friends` | Lists friends who can be added to a match. |
| `create_match` | Creates a card night match and invites players by username. |
| `add_round` | Adds one round's scores to a match you created. |
| `get_standings` | Returns a match leaderboard, with win chances when a round count is planned. |
| `list_my_matches` | Lists your matches, newest first, active or ended. |
| `end_match` | Ends a match you created and returns the final standings. |
| `describe_data` | Returns the export dictionary as CSV: one row per column with dataset, column, type and meaning. |
| `export_data` | Returns one page of a dataset as CSV, with a cursor for the next page. |
| `showdown_review` | Reviews your Least Showdown play as compact JSON: summary rates, strengths, weaknesses, the worst moves and missed winning Shows. See [Showdown review](#showdown-review). |

Tool errors come back as text with `isError: true`.

## Playing for you

Your assistant can play live games for you: it creates the match, invites friends, reads the table from your seat, sees the legal moves and makes a move. The server runs every move through the same engine and rules the app uses, so an illegal move is refused with the reason. The assistant chooses the moves; the server supplies the view, the legal list and the enforcement. Moves made this way look the same as moves made in the app.

Games that can be played through these tools: `least-showdown` and classic UNO (`uno`). Other live games can still be played in the app.

| Tool | What it does |
| --- | --- |
| `live_create_match` | Creates a match for `game` (`least-count`, `least-showdown` or `uno`) and invites players by username. `play_mode: "online"` runs the table on the server; `deck_count` applies to games with decks. |
| `add_player` | Invites one of your friends to a match you created. They must accept before they can play. |
| `live_deal` | Deals the next round. Only the match creator can deal. |
| `live_view` | Your view of the table: your hand, the open cards, scores, phase and `your_turn`. Compact JSON or CSV, whichever is shorter. Other players' hands never appear. |
| `live_legal_actions` | Your legal moves as CSV, one row per move with an `action_id`, `kind`, `cards` and `options`. Capped at 200 rows, and the result says when it is capped. |
| `live_act` | Makes one move. Pass `action_id` from the latest list (preferred), or a full `action` object the game validates. Optional `version` refuses the move if the table has changed since you read it. Returns the table after the move. |
| `live_wait` | Waits up to 20 seconds for the table to change after `version`. Returns the new view, or `{"unchanged":true,"version":N}` when nothing happened. |
| `live_cancel` | Cancels the round in progress without recording it. Only the match creator can cancel. |
| `game_rules` | The rules of `least-showdown` or `uno` as plain text. |

Access:

- A seated player can list and make moves. A spectator can view the table and nothing else.
- A match you cannot see returns "Match not found", the same as a missing one.
- Only the match creator can deal, cancel or add players.

The loop an assistant should run:

1. Call `game_rules` once for the game, so it knows the rules.
2. After `live_create_match`, wait for the invitees to accept, then call `live_deal`.
3. Call `live_view` to get the version and the table. If `your_turn` is `false`, call `live_wait` with that version and repeat.
4. If `your_turn` is `true`, call `live_legal_actions`, choose one `action_id`, and call `live_act` with that id and the version you read.
5. When a round ends, its scores are recorded. The creator calls `live_deal` for the next round.

A strategy prompt you can paste into your assistant:

> You are playing Least Showdown for me through Playing Cards. Read the rules with game_rules first. On each turn, read my hand with live_view and the legal moves with live_legal_actions, then pick one move with live_act. Keep my hand total low: put down high cards and keep low cards. Take the open card only when it lowers my total. Call show only when my total is the lowest at the table and I am confident no one is lower. When it is not my turn, call live_wait and check again. Tell me the result of each round in one line.

## Exporting data

Call `describe_data` once to learn the schema, then call `export_data` for each dataset you need.

`export_data` inputs:

- `dataset` (required): one of the datasets below.
- `game`: a game key such as `least-count`, `least-showdown`, `uno`, `uno-no-mercy`, `liar-s-uno` or `uno-flip`. `other` means games outside that list. `all` (the default) means every game.
- `matchId`: restrict to one match. A match you cannot view gets the same "not found" answer as a missing one.
- `since`: an ISO date. Only matches created on or after it.
- `limit`: rows per page, 1 to 1000, default 500.
- `cursor`: the `nextCursor` from the previous page. Omit it for the first page.

Result, as JSON text:

```json
{"csv":"match_id,round,player_username,score,wrong_show,entered_at\n...","nextCursor":"eyJtIjoi...","rows":500}
```

`nextCursor` is `null` on the last page. Cursors are opaque; do not build them yourself.

### Datasets

| Dataset | One row per | Scope |
| --- | --- | --- |
| `matches` | match | matches you can view; `your_*` fields are yours |
| `rounds` | score entered in a round | matches you can view |
| `standings` | player in a match | matches you can view |
| `online_deals` | online deal | matches you can view |
| `online_moves` | move in an online deal | matches you can view |
| `move_quality` | player in a match | online matches you can view |
| `player_stats` | game, plus an `all` row | your own stats only |
| `records` | fastest-to record per game and kind | matches you can view |
| `milestones` | milestone you unlocked | your own only |

`matchId` and `since` apply to the match-scoped datasets and to `records`. `player_stats` and `milestones` ignore them. `game` applies to every dataset that has games.

Records are worked out from the matches you can view, so they can differ from the public records page, which uses all matches or your friends.

### player_stats example

`player_stats` has one `all` row (only when `game` is `all`) and one row per game you have rated. `rating_uncertainty` is the ± shown beside the rating in the app, and `rated_rounds` counts the rounds that moved the rating. The streak and milestone columns are blank on game rows. Example, with illustrative values:

```csv
game,rating,peak_rating,rated_matches,matches,wins,win_pct,rounds,game_wins,current_game_streak,current_match_streak,current_day_streak,milestones_unlocked,rating_uncertainty,rated_rounds
all,1210,1230,4,4,2,0.38,8,3,1,0,0,1,42,20
least-count,1210,1230,4,4,2,0.38,8,3,,,,,30,12
```

### CSV format

- RFC 4180: UTF-8, `\n` line endings, a header row, and fields containing commas, quotes or line breaks wrapped in double quotes with inner quotes doubled.
- A blank cell means no value. Booleans are `true` or `false`.
- Timestamps are UTC ISO 8601. Cards use the compact two-character codes, such as `9D`, `TS`, `X1`.
- Usernames stand in for seat numbers and user ids.

### Paging

Match-scoped datasets page through matches in creation order. A page can end partway through a match, and the cursor records where to resume. Other datasets page by offset. Concatenating every page gives the same rows as one large page.

### Example

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "export_data",
    "arguments": { "dataset": "online_moves", "game": "uno-flip", "limit": 200 }
  }
}
```

## Showdown review

`showdown_review` answers "how am I doing in Least Showdown, where am I going wrong, and what should I do better?" from your own online play. It reads completed deals only, from the stored round history, and never a table still in play.

Inputs, all optional:

- `player`: a username to review. Defaults to you. Only matches you both can view count.
- `game`: `least-showdown` (the default, and the only game with online rounds).
- `since`, `until`: ISO dates. Only rounds that ended in that window count.
- `matchIds`: up to 50 matches. Matches you cannot view are "not found".
- `topN`: how many mistakes and missed Shows to list, 1 to 25, default 10.

Output keys:

| Key | What it holds |
| --- | --- |
| `player`, `game`, `window` | Whose review this is and the window used. |
| `summary` | Rounds played, Shows called, correct and wrong Shows, Show success rate, average hand total and lap at Show, missed winning Shows, ideal Show wins, average regret, best-move percentage, luck on deck draws, and regret split by open-pile and deck draws. |
| `sample` | `null`, or a warning when you have fewer than 5 rounds. A warning comes with no strengths or weaknesses. |
| `strengths`, `weaknesses` | Up to 3 short lines each, chosen by fixed rules and thresholds in `src/lib/mcp/analysis/rules.ts`. |
| `mistakes` | The worst non-best moves by regret: `match_id`, `deal_number`, `move_index`, `move` (the compact move code), `best_move`, `regret` and `phase` (`early`, `middle` or `late` by lap). |
| `missedShows` | Turns where you were strictly lowest and did not call Show: `match_id`, `deal_number`, `move_index`, `lap`, `hand_total` and `lowest_other_total`. |
| `drillDown` | One hint per section naming the `export_data` call that shows the same deal in full. |

Each move in `mistakes` and each turn in `missedShows` points at a deal, so `export_data` with `dataset=online_moves` and `matchId` gives the full move list for it.

Example, with illustrative values for a player with 12 rounds:

```json
{
  "player": { "username": "harsh", "name": "Harsh" },
  "game": "least-showdown",
  "window": { "since": null, "until": null },
  "summary": {
    "rounds_played": 12, "shows_called": 5, "correct_shows": 4, "wrong_shows": 1,
    "show_success_rate": 0.8, "avg_show_total": 9.4, "avg_show_lap": 3.2,
    "missed_winning_shows": 9, "ideal_show_wins": 3, "best_move_pct": 58.33,
    "avg_regret": 2.1, "luck_on_deck_draws": -0.6, "open_pile_draws": 14, "deck_draws": 21,
    "avg_regret_open_draws": 0.8, "avg_regret_closed_draws": 3.4
  },
  "sample": null,
  "strengths": ["Right on 4 of 5 Shows (80%).", "Open-pile picks cost 0.8 points of regret on average."],
  "weaknesses": ["Lowest hand but no Show 9 times (0.8 per round).", "Deck draws cost 3.4 points of regret on average. Check the open card first."],
  "mistakes": [
    { "match_id": "66b1f0c2a9d4e3f2b1c0a7d8", "deal_number": 4, "move_index": 6, "move": "0KSc4H",
      "best_move": "Put down KS, take 2H from the open pile", "regret": 7, "phase": "middle" }
  ],
  "missedShows": [
    { "match_id": "66b1f0c2a9d4e3f2b1c0a7d8", "deal_number": 4, "move_index": 5, "lap": 2,
      "hand_total": 12, "lowest_other_total": 19 }
  ],
  "drillDown": {
    "summary": "For per-match rates, call export_data with dataset=move_quality. For each deal, dataset=online_deals.",
    "mistakes": "Call export_data with dataset=online_moves and matchId=<match_id>, then keep the rows where deal_number and move_index match.",
    "missedShows": "Call export_data with dataset=online_moves and matchId=<match_id>, then read the same deal_number up to move_index to see how the hand got that low."
  }
}
```

Reading the example: the player called Show five times, four correctly. Nine turns were lowest-hand turns without a Show, so the weakness line points at that. The worst move gave away 7 points against the best legal move, and the drill-down hints name the calls that show the full deal.

Regret is measured in points against the best legal move, with the unknown deck card valued at the average of the cards still unseen. Luck is the average points the deck draws added against that expectation, so a negative number means the draws were kind. `avg_regret` and `best_move_pct` cover put-downs only; a Show is not a put-down.

## Privacy

- A match is visible when you created it, play in it, spectate it, or a friend of its creator or a player is in it. This is `isVisibleToViewer` in `src/lib/domain/matchAccess.ts`, the same rule as `canWatchMatch` in `src/lib/api/viewableMatch.ts`. The export checks every match against it in code, not only in the database query.
- Co-players' usernames and names can appear in matches you can view, because the app already shows them.
- Never exported: emails, password hashes, API token hashes, push subscriptions, notifications, raw user documents.
- Live tables are never read. The live game stores hold hidden hands and draw piles, and no export reads them. Past online deals are included after they end, because the app reveals them then.
- `player_stats` and `milestones` contain only the caller's own data.
- Records and standings come only from matches you can view, so another player's results in a match you cannot see do not appear.

## Code map

- `src/lib/csv/encode.ts`: the RFC 4180 encoder.
- `src/lib/mcp/export/dictionary.ts`: the dataset and column definitions, which are also the CSV headers.
- `src/lib/mcp/export/describeData.ts`: builds the `describe_data` output.
- `src/lib/mcp/export/exportData.ts`: paging and the per-dataset loaders.
- `src/lib/mcp/export/scope.ts`: the visibility query and match batches.
- `src/lib/mcp/export/rows.ts`: pure row builders.
- `src/lib/mcp/export/cursor.ts`, `gameFilter.ts`: cursor and game-filter helpers.
- `src/lib/mcp/toolKit.ts`: the tool definition types and the shared username helpers.
- `src/lib/mcp/analysis/`: `showdown_review`. `tools.ts` registers it, `loadReviewRounds.ts` reads the visible deals, `review.ts` builds the output, and `rules.ts` holds the strength and weakness thresholds.
- `src/lib/mcp/live/tools.ts`: the live tools (`live_*`, `add_player`, `game_rules`), registered beside the others in `server.ts`.
- `src/lib/mcp/live/context.ts`: visibility, seat and active-match checks for live tools.
- `src/lib/mcp/live/format.ts`: the compact JSON-or-CSV view and the legal-action CSV.
- `src/lib/mcp/live/actionIds.ts`: the stable `action_id` for a move.
- `src/lib/mcp/live/gameRules.ts`: the rules text for `game_rules`.
- `src/lib/live/legalActions.ts`: `legalActionsFor`, the dry-run that decides which candidate moves are legal.
