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

## Adding another card game

Parsing lives in `src/lib/cards/cardTokens.ts` (pure, tested). Each fenced block language is
routed to a renderer in the `cardTokenRenderers` map in `src/components/common/DocCards.tsx`,
keyed by the block's language. To add a game's card notation, add its parser and an entry in
that map under the new language, for example `uno`.
