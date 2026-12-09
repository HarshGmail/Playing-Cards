# Liar's UNO — rules

Mattel's bluffing UNO (2025). Some cards are played face down and you announce what they
are, truthfully or not. Anyone can call your bluff. 2–6 players.

## The deck — 112 cards

| Cards | Count |
| --- | --- |
| Number cards 0–9 in red, yellow, green and blue: one **Regular** and one **Liar's** copy of each | 80 |
| Draw Two (2 per colour) | 8 |
| Reverse (2 per colour) | 8 |
| Skip (2 per colour) | 8 |
| Wild Draw Four | 2 |
| Wild Liar's Challenge | 6 |

**Liar's Cards** have a white circle in their corners. Every action card is a Liar's Card,
except the Wild Liar's Challenge.

```uno
R5 LR5
A Regular card (left) is played face up. A Liar's Card (right) has white circles in its corners and is played face down
```

## Setup

1. The dealer shuffles and deals **7 cards** to each player. The rest is the **draw pile**.
2. Turn the top card over to start the **discard pile**. If it is an action card, ignore it
   and turn over another. A Liar's number card here counts as a normal card.
3. The player to the dealer's left goes first; play moves clockwise.

## A turn

Play exactly one card, then your turn ends.

- **Regular Cards** are always played **face up** and must match the top discard by
  colour, number or symbol.
- **Liar's Cards** are always played **face down**. As you play one, announce what it is.

You may choose not to play even when you can. You then draw, as if you had nothing to play.

### Telling the truth, or not

With a Liar's Card you can tell the truth, or bluff with any Liar's Card at any time. A bluff
must be **plausible**: you can only claim a card that would be a legal play. On a green 5 you
could claim any green card, any 5, or a Wild Draw Four.

```uno
GR B5 W4
Legal claims on a green 5: a green card, a 5 of any colour, or a Wild Draw Four
```

You may **never** play a Regular Card face down. If you are challenged and it turns out to be
a Regular Card, take it back and draw **6**, even if what you claimed was true.

## Challenges

After a face-down play, **any** other player may challenge before the next player's turn
starts. The card is revealed:

| Result | What happens |
| --- | --- |
| **Truth** | The challenger draws 1. The card's effect still happens. |
| **Lie** | The bluffer takes the card back and draws 1. The claimed effect is cancelled. |
| **Nobody challenges** | The card counts as whatever was claimed, including its action. |

```uno
back
Played face down: the others see only the claim, not the card
```

## Drawing

Draw one card when you have no playable Regular Card and no Liar's Cards, or when you choose
not to play. If the drawn card can be played, you may play it at once; either way, your turn
then ends. When the draw pile runs out, shuffle the discard pile into a new one.

## Action cards

Unchallenged claims trigger these; caught bluffs cancel them.

| Card | What it does |
| --- | --- |
| **0** | Everyone passes their hand to the next player in the current direction of play. |
| **7** | You **must** swap hands with a player of your choice. |
| **Draw Two** | Next player draws 2 and misses their turn. Plays on a Draw Two or the same colour. No stacking: you cannot pass it on with your own Draw Two. |
| **Reverse** | Direction of play reverses. Plays on a Reverse or the same colour. |
| **Skip** | Next player misses their turn. It cannot be countered with your own Skip. |
| **Wild Draw Four** | Choose the colour. Next player draws 4 and misses their turn. No restriction on when it can be played. |

```uno
LBD LGR LYS LW4
Liar's Cards with the actions above: Draw Two, Reverse, Skip and Wild Draw Four. Each is played face down
```

```uno
Y0 B7
A 0 passes every hand on. A 7 swaps your hand with a player you choose
```

### Wild Liar's Challenge

Always played **face up**.

```uno
WL
Wild Liar's Challenge: played face up, and always playable, like a Wild
```

1. Choose a colour.
2. Every other player puts one card face down and claims it is that colour. If they have
   none, they may put down any card and lie.
3. You reveal those cards one player at a time, in an order you choose. Every liar you catch
   takes their card back and draws 1. Keep going until you find someone who told the truth,
   or until everyone has been checked.
4. Truthful and unchecked players discard their cards underneath the Wild Liar's Challenge.
5. Your chosen colour is now in play.

Anyone who empties their hand this way wins. If several players go out at once, they share
the win.

## Calling UNO

Say **"UNO!"** when you are down to one card. If someone catches you before the next player's
turn, draw **2**.

## Winning

The first player to play their last card wins. If that last card went down face down, it can
be challenged. If it was a lie, the player takes it back, draws 1 and play continues. If it
was true, they win.

## Scoring in the app

Scoring is up to your table. Agree how you score each round, then pick **Highest score
wins** or **Lowest score wins** when you create the match.

## Live play decisions

How the app plays the rules above. Code: `src/lib/live/uno/liars/`.

- **Card codes.** Liar's copies carry an `L` prefix (`LR5`, `LRD`, `LW4`). Regular number cards
  use the classic codes (`R5`). The Wild Liar's Challenge is `WL`. The view never sends the
  real code of a face-down card; it sends only the claim.
- **Claims.** A claim must be a card that would be a legal play on the open card, by colour,
  number or symbol, or a Wild Draw Four. A Wild Draw Four claim takes the colour chosen with it.
  A claimed colour becomes the colour in play, even if it differs from the real card.
- **Regular cards face down.** The engine accepts a Regular card played face down, because the
  rule punishes it on a challenge rather than forbidding it. The app never offers it.
- **Effects follow the claim.** A face-down claim applies its effect at once: the next player
  takes the penalty, is skipped, or play reverses. A caught bluff undoes it and the turn moves on
  from the bluffer. A claimed 0 or 7 changes hands when the claim closes (the next player acts, or
  a challenge proves it true). A caught bluff leaves the hands alone.
- **Challengers.** Any other seated player may challenge; the first challenge decides. A true
  claim draws the challenger 1. A lie or a caught Regular card draws nothing for the challenger.
- **Window.** The window closes when the turn holder acts: a play, a draw, or any other action
  that applies the claim.
- **Going out on a bluff.** The win waits for the window. The next player takes **Accept the
  win**, or someone challenges. A lie cancels the win and play goes on. A true card ends the
  round and any penalty it carried is drawn first. A 0 or 7 going out does nothing, because there
  is no hand left to pass or swap.
- **Wild Liar's Challenge.** Played face up and always playable, like a Wild. Every other player
  must put down a card of the chosen colour if they hold one; otherwise any card, which is a lie.
  The reveals follow the rules: the first truthful card stops them. A Regular card of the chosen
  colour counts as truthful here; the Regular face-down penalty applies to ordinary turns only.
- **Shared wins.** Everyone with an empty hand once the challenge is settled wins. The chooser
  counts if the Wild Liar's Challenge was their last card.
- **UNO.** Checked on plays, as in classic. Answering a challenge does not check UNO, so a player
  who drops to one card that way is not caught.
- **Opening card.** The first number card is turned up (Liar's number cards count as normal).
  Action cards are put back into the deck at random. Nothing takes effect on the first turn.
- **Drawing.** A drawn Liar's Card is always playable, so it can be played face down. A drawn Wild
  Liar's Challenge is playable too.
- **Scoring.** The winners score 0. Others score the face value of their number cards, 20 for
  each Liar's action card and 50 for each wild.
- **Demo.** Two scripted players, with a fixed deck. Every coach step is shown in the order the
  round plays out.
