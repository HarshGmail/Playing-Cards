# Rules docs: card notation

The public rules pages render `docs/*.md` through `src/components/common/MarkdownDoc.tsx`. Cards
in those docs are drawn as real card faces, using the syntax below.

## Inline cards

Inline code that is exactly one card becomes a small card face next to the text. Anything else in
backticks stays as code.

| Written | Shows |
| --- | --- |
| `Q♠` | queen of spades |
| `10♦` | ten of diamonds |
| `7♥` | seven of hearts |
| `Joker` | printed joker |

Ranks are `A`, `2`–`10`, `J`, `Q`, `K`. Suits are `♠` `♥` `♣` `♦`.

## Card rows

A fenced block with the language `cards` draws a centred, wrapping row of cards. The first line
lists the cards separated by spaces. The optional second line is a caption under the row.

````
```cards
7♦ 8♦ 9♦
A sequence of the same suit
```
````

A token that is not card notation (for example `Z?`) is drawn as a plain text chip.

## UNO cards

A fenced block with the language `uno` draws UNO cards with the same layout as `cards`. The
first line lists the codes separated by spaces, exactly as the engine codes them. The optional
second line is a caption.

````
```uno
R7 BD W4 LR5
A red 7, a blue Draw Two, a Wild Draw Four and a Liar's red 5
```
````

| Code | Card |
| --- | --- |
| `R7` | Red 7. A number is its colour letter and its digit |
| `BD` | Blue Draw Two. An action is its colour letter and its action letter |
| `GR` | Green Reverse |
| `YS` | Yellow Skip |
| `RF` | Red Draw Four (No Mercy) |
| `RE` | Red Skip Everyone (No Mercy) |
| `RA` | Red Discard All (No Mercy) |
| `BI` | Blue Draw One (Flip Light Side) |
| `PV` | Pink Draw Five (Flip Dark Side) |
| `RK` | Red Flip (Flip Light Side). Dark Side Flip is `PK` |
| `W` | Wild |
| `W2` | Wild Draw Two (Flip Light Side) |
| `W4` | Wild Draw Four |
| `WD` | Wild Draw Color (Flip Dark Side) |
| `WR4` | Wild Reverse Draw Four (No Mercy) |
| `W6` | Wild Draw Six (No Mercy) |
| `W10` | Wild Draw Ten (No Mercy) |
| `WC` | Wild Color Roulette (No Mercy) |
| `LR5` | Liar's red 5. The `L` prefix marks a Liar's Card |
| `LBD` | Liar's blue Draw Two |
| `LW4` | Liar's Wild Draw Four |
| `WL` | Wild Liar's Challenge |
| `R7/P7` | Flip card: red 7 on the Light Side, pink 7 on the Dark Side |
| `back` | The back of a card |

Colour letters are `R` red, `Y` yellow, `G` green and `B` blue for the Light Side, and `P` pink,
`T` teal, `O` orange and `U` purple for the Dark Side. Action letters are `I` Draw One, `D` Draw
Two, `F` Draw Four, `V` Draw Five, `R` Reverse, `S` Skip, `E` Skip Everyone, `A` Discard All and
`K` Flip. Wilds are `W` followed by their letters: `W2`, `W4`, `WD`, `WR4`, `W6`, `W10` and `WC`.

A token that is not UNO notation is drawn as a plain text chip.

## Adding another card game

Parsing lives in `src/lib/cards/cardTokens.ts` for playing cards and `src/lib/cards/unoCardTokens.ts`
for UNO (both pure, tested). Each fenced block language is routed to a renderer in the
`cardTokenRenderers` map in `src/components/common/DocCards.tsx`, keyed by the block's language.
To add a game's card notation, add its parser and an entry in that map under the new language.
