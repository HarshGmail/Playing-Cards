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
| `set_play_mode` | Switches a match you created between `online` (the table runs on the server) and `track` (score only). See [Switching play mode](#switching-play-mode). |
| `describe_data` | Returns the export dictionary as CSV: one row per column with dataset, column, type and meaning. |
| `describe_filters` | Returns, per dataset, the filters, outcomes and optional columns `export_data` accepts, as CSV. |
| `export_data` | Returns one page of a dataset as CSV, with a cursor for the next page. Can filter, project, sort and aggregate. |
| `showdown_review` | Reviews your Least Showdown play as compact JSON: summary rates, strengths, weaknesses, the worst moves and missed winning Shows. See [Showdown review](#showdown-review). |
| `edit_round_scores` | Corrects one round of a match you created: every player's score, and anyone who dropped out. See [Managing matches](#managing-matches). |
| `rename_match` | Renames a match you created. Only the name changes. |
| `delete_match` | Deletes a match you created, for everyone. For mistakes only, and it cannot be restored. |
| `add_player_directly` | Adds one of your friends to a match you created at once, with no invite. |

Tool errors come back as text with `isError: true`.

## Playing for you

Your assistant can play live games for you: it creates the match, invites friends, reads the table from your seat, sees the legal moves and makes a move. The server runs every move through the same engine and rules the app uses, so an illegal move is refused with the reason. The assistant chooses the moves; the server supplies the view, the legal list and the enforcement. Moves made this way look the same as moves made in the app.

Games that can be played through these tools: `least-showdown` and classic UNO (`uno`). Other live games can still be played in the app.

| Tool | What it does |
| --- | --- |
| `live_create_match` | Creates a match for `game` (`least-count`, `least-showdown` or `uno`) and invites players by username. `play_mode: "online"` runs the table on the server; `deck_count` applies to games with decks. |
| `add_player` | Invites one of your friends to a match you created. They must accept before they can play. |
| `live_deal` | Deals the next round. Only the match creator can deal. |
| `live_view` | Your view of the table: your hand, the open cards, scores, phase and `your_turn`. Compact JSON or CSV, whichever is shorter. Other players' hands never appear. A designated spectator gets every seat's hand under `table.allHands` and the next five closed cards under `table.upcomingCards`, only when the match has spectators-see-hands turned on (`spectators_see_hands` in the view says whether it is). See [LIVE_GAMES.md](LIVE_GAMES.md#spectator-view). |
| `live_legal_actions` | Your legal moves as CSV, one row per move with an `action_id`, `kind`, `cards` and `options`. Capped at 200 rows, and the result says when it is capped. |
| `live_act` | Makes one move. Pass `action_id` from the latest list (preferred), or a full `action` object the game validates. Optional `version` refuses the move if the table has changed since you read it. Returns the table after the move. |
| `live_wait` | Does not wait. Returns the current table with `your_turn`, the current `version`, and `changed`, which is `true` when the version moved since the `version` you pass. Call it about once a second while it is not your turn. |
| `live_cancel` | Cancels the round in progress without recording it. Only the match creator can cancel. |
| `game_rules` | The rules of `least-showdown` or `uno` as plain text. |

Access:

- A seated player can list and make moves. A spectator can view the table and nothing else.
- A match you cannot see returns "Match not found", the same as a missing one.
- Only the match creator can deal, cancel or add players.

The loop an assistant should run:

1. Call `game_rules` once for the game, so it knows the rules.
2. After `live_create_match`, wait for the invitees to accept, then call `live_deal`.
3. Call `live_view` to get the version and the table. If `your_turn` is `false`, call `live_wait` with that version about once a second until `your_turn` is `true`.
4. If `your_turn` is `true`, call `live_legal_actions`, choose one `action_id`, and call `live_act` with that id and the version you read.
5. When a round ends, its scores are recorded. The creator calls `live_deal` for the next round.

A strategy prompt you can paste into your assistant:

> You are playing Least Showdown for me through Playing Cards. Read the rules with game_rules first. On each turn, read my hand with live_view and the legal moves with live_legal_actions, then pick one move with live_act. Keep my hand total low: put down high cards and keep low cards. Take the open card only when it lowers my total. Call show only when my total is the lowest at the table and I am confident no one is lower. When it is not my turn, call live_wait and check again. Tell me the result of each round in one line.

## Managing matches

These tools do what the match creator can do in the app, with the same rules. They run as you, so they carry your full powers over the matches you created.

- `edit_round_scores(match_id, round, scores, dnf_usernames)`: `scores` lists every player in that round as `{username, value}`, and `dnf_usernames` lists anyone who dropped out after it. The validation is the app's round-edit schema. The score history is kept and the standings and stats are recalculated. Wrong-show flags are not changed by an edit. Online matches and ended matches can be edited, as they can in the app.
- `rename_match(match_id, name)`: the name is trimmed and must be 3 to 50 characters. The game, rank preference, target rounds and deck count stay as they are.
- `delete_match(match_id)`: deletes the match for every player. It disappears from the app, from `list_my_matches`, from standings and from exports. This is a soft delete (`deletedAt` is set), and nothing in Playing Cards restores a deleted match, so neither the app nor these tools can undo it. Use it only for a match created by mistake. The app asks for confirmation before it deletes; these tools do not, so an assistant should confirm with you first.
- `add_player_directly(match_id, username)`: adds one of your accepted friends to the roster at once. The friend is told they were added and can play straight away. Anyone who is not your friend is refused with "Only friends can be added directly. Invite everyone else.", and nothing is added. Use `add_player` to invite anyone else.

Who may use them: only the creator of the match, the same as in the app. A match you cannot see returns "Match not found.", the same as a missing match. A match you can see but did not create returns "Forbidden", the app's own error.

## Exporting data

Call `describe_data` once to learn the columns, and `describe_filters` to learn which filters each dataset takes. Then call `export_data` for each dataset you need. Ask for exactly the rows and columns you need: filters, `fields`, `orderBy` and `groupBy` are applied on the server.

`export_data` inputs:

- `dataset` (required): one of the datasets below.
- `game`: a game key such as `least-count`, `least-showdown`, `uno`, `uno-no-mercy`, `liar-s-uno` or `uno-flip`, or a list of up to 10 of them. `other` means games outside that list. `all` (the default) means every game.
- `matchId`: restrict to one match. A match you cannot view gets the same "not found" answer as a missing one.
- `matchIds`: a list of up to 50 match ids. Matches you cannot view are skipped.
- `since`: an ISO date. Only matches created on or after it.
- `until`: an ISO date or time. Only matches created before it. A bare date includes that whole day.
- `player`, `opponent`: usernames. See the filters table.
- `dealFrom`, `dealTo`, `roundFrom`, `roundTo`: number ranges, starting at 1.
- `outcome`: one value from the outcomes list for the dataset.
- `minRegret`, `maxRegret`: regret ranges.
- `fields`: the columns to return, in this order. Default: every default column.
- `orderBy`, `order`: sort by a column, `asc` (default) or `desc`.
- `groupBy`, `aggregate`: summarise instead of listing rows. See Aggregates below.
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

### Filters

All filters combine with AND. Filters can only narrow what you can already see.

| Filter | Meaning | Datasets |
| --- | --- | --- |
| `game` | One game key or a list of up to 10. | all except `milestones` |
| `matchId`, `since` | As above. | match datasets, `records` |
| `matchIds` | Up to 50 match ids. | match datasets, `records` |
| `until` | Matches created before this ISO date or time. | match datasets, `records` |
| `player` | A username. Keeps rows where that player is involved: on matches, the player is in the roster; on rounds, standings and move_quality, the player's own rows; on deals, the player was seated; on moves, the player acted. On `records`, the record holder. | match datasets, `records` |
| `opponent` | A username. Keeps matches where the player (default you) and the opponent both played. | match datasets |
| `outcome` | One value from the table below, read for the player (default you). Deal show outcomes count only shows the player called when `player` is set. | `matches`, `online_deals`, `online_moves` |
| `dealFrom`, `dealTo` | Deal number range. | `online_deals`, `online_moves` |
| `roundFrom`, `roundTo` | Round number range. | `rounds`, `online_deals` |
| `minRegret`, `maxRegret` | Regret range. Players' average regret on `move_quality`; points lost per move on `online_moves`. | `move_quality`, `online_moves` |

Outcomes:

| Dataset | Values |
| --- | --- |
| `matches` | `won` (first in an ended match), `lost` (ended, not first), `dnf` |
| `online_deals` | `show_correct`, `show_wrong`, `no_show` (cancelled) |
| `online_moves` | `show`, `pick_open`, `pick_closed`, `no_pick` |

A filter that does not apply to a dataset is an error that names the filters the dataset accepts. An unknown username returns no rows, the same as a player you share no match with.

### Projection and optional columns

`fields` picks columns and sets their order. Unknown names are an error that lists the valid columns. Two columns are optional: they are not in the default output but can be named in `fields`, `orderBy`, `groupBy` or `aggregate`:

- `rounds.game`: the game key of the match the score belongs to.
- `online_moves.regret`: points lost against the best move. Blank for a Show.

`describe_filters` lists them per dataset.

### Sorting and paging

`orderBy` sorts the rows before paging. Blank values sort last in both directions, and ties keep a stable order by match and row. `nextCursor` then encodes the last row's sort value and position, not an offset, so the next page starts just after it. A cursor only works with the same `dataset`, `orderBy` and `order` it came from.

Without `orderBy`, match-scoped datasets page through matches in creation order. A page can end partway through a match, and the cursor records where to resume. Other datasets page by offset. Concatenating every page gives the same rows as one large page.

### Aggregates

`groupBy` is a list of up to 5 column names. `aggregate` is a list of up to 10 `{column, fn}` objects, where `fn` is one of:

- `count`: rows where the column is not blank. Works on any column.
- `sum`, `avg`, `min`, `max`: numeric columns only (integer and decimal). Blank values are skipped. Results are rounded to two decimals.

The output is a CSV with the group columns first and then one column per aggregate, named `fn_column`, for example `avg_score`. With no `groupBy` the result is one row. An aggregate over no rows gives one row, with a count of 0 and blank averages.

Aggregate queries ignore `limit` and `cursor`, and cannot be combined with `fields`, `orderBy` or `order`. They read every matching row, so a query that would read more than 20,000 rows is refused with a message to narrow it using `matchIds`, `since`, `until`, `game` or `player`.

### CSV format

- RFC 4180: UTF-8, `\n` line endings, a header row, and fields containing commas, quotes or line breaks wrapped in double quotes with inner quotes doubled.
- A blank cell means no value. Booleans are `true` or `false`.
- Timestamps are UTC ISO 8601. Cards use the compact two-character codes, such as `9D`, `TS`, `X1`.
- Usernames stand in for seat numbers and user ids.

### player_stats example

`player_stats` has one `all` row (only when `game` is `all`) and one row per game you have rated. `rating_uncertainty` is the ± shown beside the rating in the app, and `rated_rounds` counts the rounds that moved the rating. The streak and milestone columns are blank on game rows. Example, with illustrative values:

```csv
game,rating,peak_rating,rated_matches,matches,wins,win_pct,rounds,game_wins,current_game_streak,current_match_streak,current_day_streak,milestones_unlocked,rating_uncertainty,rated_rounds
all,1210,1230,4,4,2,0.38,8,3,1,0,0,1,42,20
least-count,1210,1230,4,4,2,0.38,8,3,,,,,30,12
```

### Examples

Each example is the `arguments` of a `tools/call` request for `export_data`. Replace `your_username`, `fred` and the match id with real values.

1. My average score per game over the last 30 days:

   ```json
   {"dataset":"rounds","player":"your_username","since":"2026-11-12","groupBy":["game"],"aggregate":[{"column":"score","fn":"avg"}]}
   ```

   Returns `game,avg_score` with one row per game.

2. My show outcomes against one opponent:

   ```json
   {"dataset":"online_deals","player":"your_username","opponent":"fred","outcome":"show_correct","aggregate":[{"column":"match_id","fn":"count"}]}
   ```

   Returns `count_match_id`. Change `outcome` to `show_wrong` for the wrong shows.

3. The 10 biggest regret moves in my online games:

   ```json
   {"dataset":"online_moves","player":"your_username","orderBy":"regret","order":"desc","limit":10,"fields":["match_id","deal_number","move_index","put_down","pick","regret"]}
   ```

4. A single deal's moves:

   ```json
   {"dataset":"online_moves","matchId":"<match id>","dealFrom":3,"dealTo":3,"fields":["move_index","seat_username","put_down","pick","got"]}
   ```

A plain call, such as `{"dataset":"rounds","limit":200}`, returns the same CSV it always did.

### Example JSON-RPC call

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
    "avg_regret": 2.1, "luck_on_deck_draws": 0.6, "open_pile_draws": 14, "deck_draws": 21,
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

Regret is measured in points against the best legal move, with the unknown deck card valued at the average of the cards still unseen. Luck is the average of expected total minus actual total over deck draws, so a positive number means the draws were lower than expected (lucky) and a negative number means they were higher (unlucky). `avg_regret` and `best_move_pct` cover put-downs only; a Show is not a put-down.

## Privacy

- A match is visible when you created it, play in it, spectate it, or a friend of its creator or a player is in it. This is `isVisibleToViewer` in `src/lib/domain/matchAccess.ts`, the same rule as `canWatchMatch` in `src/lib/api/viewableMatch.ts`. The export checks every match against it in code, not only in the database query.
- Filters narrow the matches after this check. A `player`, `opponent` or `matchIds` filter cannot reach a match you cannot view, and an unknown username gives the same empty answer as a stranger's.
- Co-players' usernames and names can appear in matches you can view, because the app already shows them.
- Never exported: emails, password hashes, API token hashes, push subscriptions, notifications, raw user documents.
- Live tables are never read. The live game stores hold hidden hands and draw piles, and no export reads them. Past online deals are included after they end, because the app reveals them then.
- `player_stats` and `milestones` contain only the caller's own data.
- Records and standings come only from matches you can view, so another player's results in a match you cannot see do not appear.

## Code map

- `src/lib/csv/encode.ts`: the RFC 4180 encoder.
- `src/lib/mcp/export/dictionary.ts`: the dataset and column definitions, the filters each dataset accepts, and the outcomes.
- `src/lib/mcp/export/describeData.ts`: builds the `describe_data` output.
- `src/lib/mcp/export/describeFilters.ts`: builds the `describe_filters` output.
- `src/lib/mcp/export/query.ts`: validates an export request into a plan, and resolves usernames.
- `src/lib/mcp/export/queryInput.ts`: the small input helpers the tool layer uses.
- `src/lib/mcp/export/exportData.ts`: paging, sorting, aggregates and the per-dataset loaders.
- `src/lib/mcp/export/records.ts`: builds each row with its participants, shower and outcome, for filters.
- `src/lib/mcp/export/filters.ts`: the per-row filter check.
- `src/lib/mcp/export/sortPage.ts`: sort order and the position after a cursor.
- `src/lib/mcp/export/aggregate.ts`: groupBy and aggregate functions.
- `src/lib/mcp/export/scope.ts`: the visibility query, match batches and username lookup.
- `src/lib/mcp/export/rows.ts`: pure row builders.
- `src/lib/mcp/export/cursor.ts`, `gameFilter.ts`: cursor and game-filter helpers.
- `src/lib/mcp/toolKit.ts`: the tool definition types and the shared username helpers.
- `src/lib/mcp/analysis/`: `showdown_review`. `tools.ts` registers it, `loadReviewRounds.ts` reads the visible deals, `review.ts` builds the output, and `rules.ts` holds the strength and weakness thresholds.
- `src/lib/mcp/manage/tools.ts`: the match management tools (`edit_round_scores`, `rename_match`, `delete_match`, `add_player_directly`). They call the service functions in `src/lib/matches/service.ts` and `src/lib/matches/addFriendDirectly.ts`, the same ones the app's routes call.
- `src/lib/mcp/live/tools.ts`: the live tools (`live_*`, `add_player`, `game_rules`), registered beside the others in `server.ts`.
- `src/lib/mcp/live/context.ts`: visibility, seat and active-match checks for live tools.
- `src/lib/mcp/live/format.ts`: the compact JSON-or-CSV view and the legal-action CSV.
- `src/lib/mcp/live/actionIds.ts`: the stable `action_id` for a move.
- `src/lib/mcp/live/gameRules.ts`: the rules text for `game_rules`.
- `src/lib/live/legalActions.ts`: `legalActionsFor`, the dry-run that decides which candidate moves are legal.

## Switching play mode

`set_play_mode` takes `match_id` and `play_mode` (`online` or `track`, where `track` is score only). Only the match creator can switch; anyone else gets a forbidden error. Switching to score only is refused while a live round is in progress, so cancel that round with `live_cancel` first; nothing is cancelled automatically. A switch never changes a saved round, score or standing.
