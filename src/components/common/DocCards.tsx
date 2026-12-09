import { isValidElement, type ReactNode } from 'react';
import PlayingCard from '@/components/match/online/PlayingCard';
import { parseCardsBlock, parseCardToken, type CardToken } from '@/lib/cards/cardTokens';

type CardTokenRenderer = (source: string) => ReactNode;

const LANGUAGE_CLASS = /(?:^|\s)language-([\w-]+)/;
const BLOCK_CARD_SIZE = 'sm';

const CARD_ROW_CLASSES =
  'not-prose my-6 rounded-xl border border-gray-200 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-800/60';
const CARD_ROW_CAPTION_CLASSES = 'mt-3 text-center text-sm text-gray-600 dark:text-gray-300';
const CHIP_CLASSES =
  'inline-flex h-14 items-center rounded-md border border-gray-300 bg-white px-2 font-mono text-sm text-gray-700 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-200';

function CardTokenView({ token }: { token: CardToken }) {
  if (token.code === null) {
    return <span className={CHIP_CLASSES}>{token.text}</span>;
  }
  return <PlayingCard code={token.code} size={BLOCK_CARD_SIZE} />;
}

function renderCardsBlock(source: string): ReactNode {
  const { tokens, caption } = parseCardsBlock(source);
  return (
    <figure className={CARD_ROW_CLASSES}>
      <div className="flex flex-wrap items-center justify-center gap-2">
        {tokens.map((token, index) => (
          <CardTokenView key={`${index}-${token.text}`} token={token} />
        ))}
      </div>
      {caption && <figcaption className={CARD_ROW_CAPTION_CLASSES}>{caption}</figcaption>}
    </figure>
  );
}

export const cardTokenRenderers: Record<string, CardTokenRenderer> = {
  cards: renderCardsBlock,
};

function languageOf(className: string | undefined): string | null {
  return className?.match(LANGUAGE_CLASS)?.[1] ?? null;
}

export function renderFencedBlock(children: ReactNode): ReactNode | null {
  if (!isValidElement<{ className?: string; children?: ReactNode }>(children)) return null;
  const language = languageOf(children.props.className);
  const renderer = language ? cardTokenRenderers[language] : undefined;
  return renderer ? renderer(String(children.props.children ?? '')) : null;
}

export function renderInlineCode(className: string | undefined, children: ReactNode): ReactNode {
  const code = className ? null : parseCardToken(String(children ?? ''));
  if (code) return <PlayingCard code={code} size="inline" as="span" />;
  return <code className={className}>{children}</code>;
}
