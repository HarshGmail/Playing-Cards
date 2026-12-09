# UNO No Mercy — rules

UNO Show 'Em No Mercy, as printed in Mattel's official instructions. It plays like classic
UNO, with four extra rules and six far nastier action cards. 2–6 players.

## Two ways to win

1. Play your last card, or
2. Knock everyone else out with the [Mercy rule](#mercy-rule) until you are the only one left.

## The deck — 168 cards

The classic colours (red, yellow, green, blue) with number cards 0–9, plus:

| Coloured action cards | Wild cards |
| --- | --- |
| Draw Two | Wild Reverse Draw Four |
| Draw Four | Wild Draw Six |
| Skip | Wild Draw Ten |
| Skip Everyone | Wild Color Roulette |
| Reverse | |
| Discard All | |

## Setup

1. Choose a dealer and shuffle. There are a lot of cards, so split the deck between a few
   people to shuffle if that helps.
2. Deal **7 cards** to each player.
3. The rest goes face down as the **draw pile**.
4. Turn the top card over to start the **discard pile**. If it is an action card, ignore it
   and turn over the next one.
5. The player to the dealer's left goes first; play moves clockwise.

## A turn

Play **one card** that matches the top of the discard pile by **colour, number or symbol**.

- **No match?** You **must keep drawing until you draw a card you can play**, then play it.
  (No single-card draw here, unlike classic UNO.)

If the draw pile runs out, shuffle the discard pile into a new draw pile.

## Special rules

### Stacking

When someone plays a Draw card (+2, +4, +6, +10) on you, you can **stack** it by playing a
Draw card of **equal or higher value** than the last one played. It adds to the penalty and
passes it on. Stacked Draw cards don't have to match colour or symbol.

Example: a +4 is played on you and you stack a +6 on top. The next player must now draw
**10**, unless they can stack a +6 or higher. This continues until someone can't play a Draw
card that equals or beats the last one, and that player takes the whole penalty.

```uno
RF W6 W10
A Draw Four, a Wild Draw Six stacked on it, then a Wild Draw Ten. The next player takes 20 unless they can stack
```

### Mercy rule

If you ever hold **25 or more cards**, you are **out of the game**. Set your hand aside until
the draw pile runs out and needs reshuffling.

### 7s: swap

Play a 7 of any colour and you **must** swap hands with a player of your choice. Play then
carries on in the current order.

### 0s: pass

Play a 0 of any colour and **every** player passes their hand to the next player in the
current direction of play.

```uno
G7 Y0
A 7 swaps hands with a player you choose. A 0 passes every hand along the direction of play
```

## Action cards

| Card | What it does |
| --- | --- |
| **Draw Two** | Next player draws 2 and misses their turn. |
| **Draw Four** | Next player draws 4 and misses their turn. |
| **Skip** | Next player misses their turn. |
| **Reverse** | Direction of play reverses. With 2 players it skips the other player, so you go again. |
| **Discard All** | Discard every card in your hand of the Discard All's colour, tucked underneath it. |
| **Skip Everyone** | Skip all the other players and take another turn. |

```uno
RF BD GS RE YR RA
The coloured action cards: Draw Four, Draw Two, Skip, Skip Everyone, Reverse and Discard All
```

```uno
RA R3 R9 B4
Your hand with a red Discard All: playing it tucks the red 3 and red 9 under it, and the blue 4 stays in your hand
```

### Wild cards

| Card | What it does |
| --- | --- |
| **Wild Reverse Draw Four** | Reverse the direction, then the next player in the new direction draws 4 and misses their turn. With 2 players it skips the other player and **you** draw 4, but you may stack to send it back. |
| **Wild Draw Six** | Next player draws 6 and misses their turn. |
| **Wild Draw Ten** | Next player draws 10 and misses their turn. |
| **Wild Color Roulette** | The next player names a colour, then turns over cards from the draw pile one at a time until they hit that colour (Wild cards don't count). They keep every card turned over and miss their turn. |

```uno
WR4 W6 W10
Wild Reverse Draw Four, Wild Draw Six and Wild Draw Ten
```

```uno
WC
Wild Color Roulette: the next player names a colour and turns cards over until one has it. They keep them all and miss their turn
```

## Calling UNO

The moment you have one card left, shout **"UNO!"**. If someone calls it before you, and
before the next player starts their turn, you draw **2**.

## Scoring in the app

Scoring is up to your table. Agree how you score each round, then pick **Highest score
wins** or **Lowest score wins** when you create the match.

## How the app plays it

The live game (`src/lib/live/uno/noMercy/`) follows the rules above. Where the sheet is silent or
leaves a choice open, it works like this.

- **Deck (168).** The sheet gives no count per card type, so the app uses: number cards 0–9 with
  two of each per colour (80); Draw Two, Draw Four, Skip, Skip Everyone, Reverse and Discard All,
  two of each per colour (48); Wild Reverse Draw Four, Wild Draw Six, Wild Draw Ten and Wild Color
  Roulette, ten of each (40). There is no plain Wild, since the sheet does not list one.
- **Opening card.** The first number card is turned up. Action cards turned up before it go to
  the bottom of the draw pile.
- **Drawing.** You may draw only when no card in your hand matches. Cards are drawn one at a time
  until one matches, and that card must be played (there is no pass). If the draw pile runs out,
  your turn passes.
- **Stacking.** Draw Two counts 2, Draw Four and Wild Reverse Draw Four count 4, Wild Draw Six 6,
  Wild Draw Ten 10. A stack needs a Draw card of equal or higher value, in any colour. The running
  total is shown on the table.
- **Wild Reverse Draw Four.** It reverses the direction. The next player in the new direction draws
  4. With two players the player who played it draws 4 and may stack to send it back.
- **Going out.** Playing your last card ends the round at once. Its effect does not happen, so a
  last Draw card does not penalise anyone and a last 7 or 0 does nothing. A Discard All that
  empties your hand counts as going out.
- **Discard All.** Every card of its colour in your hand is tucked under it on the discard pile.
  They come back only at the next reshuffle.
- **7 and 0.** A 7 swaps hands with a player still in the round that you choose. A 0 passes every
  hand one place along the direction of play, among players still in the round.
- **Two players.** Reverse works like a Skip, so you go again. Skip Everyone also gives you another
  turn.
- **Wild Color Roulette.** The next player names a colour. The named colour becomes the active
  colour. They turn cards over from the draw pile until one has that colour (wilds do not count),
  keep everything turned over, and lose their turn. If the pile runs out, they keep what they have.
- **Mercy rule.** At 25 or more cards a player is out. Their hand is set aside and counts toward
  nothing in play. Set-aside cards go back into the draw pile at the next reshuffle. The player
  stays out for the rest of the round. Out players score the points of the hand they held when
  they were set aside.
- **Winning.** The last player not out wins the round, as does playing your last card.
- **UNO and Caught.** As in classic UNO: call UNO when you play down to one card. If you do not,
  the next player may press Caught before they act, and you draw 2. A 7 or 0 that leaves you on
  one card opens the Caught window the same way.
- **Round score.** The winner scores 0. Everyone else scores the points left in their hand: number
  cards at face value, action cards 20, wilds 50. A player who is out scores the hand they held
  when they were set aside.
