# UNO Flip — rules

Every card has two sides: a **Light Side** that plays much like classic UNO, and a far
harsher **Dark Side**. A Flip card turns the whole game over. 2–10 players.

## The deck — 112 double-sided cards

| Light Side (white border) | Count | Dark Side (black border) | Count |
| --- | --- | --- | --- |
| Number cards 1–9 in blue, green, red, yellow | 72 | Number cards 1–9 in pink, teal, orange, purple | 72 |
| Draw One | 8 | Draw Five | 8 |
| Reverse | 8 | Reverse | 8 |
| Skip | 8 | Skip Everyone | 8 |
| Flip | 8 | Flip | 8 |
| Wild | 4 | Wild | 4 |
| Wild Draw Two | 4 | Wild Draw Color | 4 |

```uno
R7/P7
One card, two sides: a red 7 on the Light Side (white border) and a pink 7 on the Dark Side (black border)
```

## Setup

1. Turn every card so all the Light Sides face the same way.
2. Everyone draws a card and shows its Light Side; the highest number deals (symbols count as
   zero).
3. The dealer shuffles and deals **7 cards** each. Hold them with the **Light Side facing
   you**. Everyone can see the Dark Sides of your cards.
4. The rest is the **draw pile**, Light Side down (Dark Side up).
5. Turn the top card over, Light Side up, to start the **discard pile**.

The player to the dealer's left goes first. If the first card is an action card: Draw One
works as normal; Reverse means the dealer starts and play goes right; Skip skips the first
player; Wild lets the first player choose the colour; Wild Draw Two goes back in the deck and
you turn over another.

## A turn

On whichever side is in play, match the top discard by **number, colour or symbol**.

- **Can't match?** Draw one card. Play it at once if you can; otherwise your turn ends.
- **Don't want to play?** You may hold back a playable card and draw instead, but then you
  may only play the card you just drew.
- Turn drawn cards the same way as the rest of your hand.

When the draw pile runs out, shuffle the discard pile into a new one.

## Flipping

When a **Flip** card is played:

1. Turn the discard pile over (the Flip card ends up on the bottom).
2. Turn the draw pile over.
3. Everyone turns their hand around.

Play continues on the new side until someone plays another Flip.

```uno
RK/PK
Each side of a Flip card is a Flip. Playing either side turns the whole table over
```

## Light Side action cards

| Card | What it does | Can be played on |
| --- | --- | --- |
| **Draw One** | Next player draws 1 and misses their turn. | Same colour or another Draw One |
| **Reverse** | Direction of play reverses. | Same colour or another Reverse |
| **Skip** | Next player misses their turn. | Same colour or another Skip |
| **Flip** | Flip to the Dark Side. | Same colour or another Flip |
| **Wild** | You choose the colour (it can be the current one). | Anything |
| **Wild Draw Two** | You choose the colour; next player draws 2 and misses their turn. | Only when you hold **no card of the current colour** |

```uno
BI GR YS RK W W2
Light Side action cards: Draw One, Reverse, Skip, Flip, Wild and Wild Draw Two
```

## Dark Side action cards

| Card | What it does | Can be played on |
| --- | --- | --- |
| **Draw Five** | Next player draws 5 and misses their turn. | Same colour or another Draw Five |
| **Reverse** | Direction of play reverses. | Same colour or another Reverse |
| **Skip Everyone** | Every other player is skipped; play comes back to you. | Same colour or another Skip Everyone |
| **Flip** | Flip back to the Light Side. | Same colour or another Flip |
| **Wild** | You choose the colour. | Anything |
| **Wild Draw Color** | You choose a colour; the next player keeps drawing until they draw that colour, however many cards it takes, and misses their turn. | Only when you hold **no card of the current colour** |

```uno
PV OR UE PK WD
Dark Side action cards: Draw Five, Reverse, Skip Everyone, Flip and Wild Draw Color
```

### Challenging Wild Draw Two and Wild Draw Color

Matching numbers or action cards don't count against you; only the colour matters. If you
think one of these was played on you illegally, challenge. The player who played it shows you
their hand:

- **Guilty:** they take the penalty instead (draw 2, or draw until the chosen colour).
- **Innocent:** you take the penalty **plus 2 more** cards (4 in total for a Wild Draw Two).

No stacking: you can't pass a Draw One or Draw Five on with one of your own.

## Calling UNO

Say **"UNO!"** when you play your second-to-last card. If you're caught before the next
player's turn starts, draw **2**.

## Going out

The round ends when a player has no cards left. If the last card played is a draw card, the
next player still draws.

## Scoring in the app

Scoring is up to your table. Agree how you score each round, then pick **Highest score
wins** or **Lowest score wins** when you create the match.

## Live play: decisions

This section records how the live game (`src/lib/live/uno/flip/`) settles what the rules leave open.

**Card faces.** The real pairing is not published, so each physical card pairs its faces by a fixed
rule (`flip/deck.ts`). Colours pair red with pink, yellow with teal, green with orange and blue with
purple, and every number keeps its value. Each Light action pairs with one Dark action: Draw One with
Draw Five, Reverse with Reverse, Skip with Skip Everyone, Flip with Flip, Wild with Wild and Wild
Draw Two with Wild Draw Color. That gives 72 number pairs, 32 coloured action pairs and 8 wild pairs.
In the codes, `R7/P7` is a red 7 on the Light Side with a pink 7 on the Dark Side.

```uno
BI/PV W2/WD W/W
Paired faces: Draw One with Draw Five, Wild Draw Two with Wild Draw Color, and Wild with Wild
```

**Opening card.** Draw One works as normal: the first player draws 1 and misses the turn. Flip is
treated like Wild Draw Two: it goes back into the deck and another card is turned up, so every
round starts on the Light Side.

**Flipping.** The discard pile turns over, so the Flip goes to the bottom and the card that was at
the bottom becomes the open card. The draw pile turns over too (its order reverses, the same way).
Hands keep their order and only their side changes. The colour in play becomes the open card's colour
on the new side. If that card is a Wild, the next player chooses a colour before anyone plays.

**Going out on a Flip.** The flip still happens, and the round is scored on the side it ends on.

**Penalties.** Draw One and Draw Five cannot be stacked. Wild Draw Two and Wild Draw Color cannot be
stacked either. Wild Draw Color makes the target draw until the chosen colour turns up, then they
miss the turn. Going out with a penalty card still makes the next player draw, and a Wild Draw Color
going out draws until the colour turns up.

**Challenges.** Guilty and innocent work as written. The app checks the challenged hand itself and
does not show it, so the hidden faces stay private. Only the outcome is shown.

**Visibility.** Your own hand shows the faces in play, and never its other sides. Each opponent's
cards show you their other side: the Dark Side while the Light Side is in play, and the Light Side
while the Dark Side is in play. The draw pile shows the other side of its top card. Hidden faces are
never sent to any player.

**Scoring.** The app uses the published UNO Flip values (UltraBoardGames' official rules summary),
counted on the side the round ends on. The winner scores 0.

| Card | Light Side | Dark Side |
| --- | --- | --- |
| Number | face value | face value |
| Draw One | 10 | — |
| Draw Five | — | 20 |
| Reverse | 20 | 20 |
| Skip | 20 | — |
| Skip Everyone | — | 30 |
| Flip | 20 | 20 |
| Wild | 40 | 40 |
| Wild Draw Two | 50 | — |
| Wild Draw Color | — | 60 |

**Reverse and Skip Everyone.** With two players Reverse works like a Skip. Skip Everyone skips every
other player, so the turn comes back to the player who played it.

**Player count.** The rules allow 2 to 10 players. The demo supports 2 to 6, like the other demos.
