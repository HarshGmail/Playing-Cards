import type { Metadata } from 'next';
import unoNoMercyRules from '../../../../docs/UNO_NO_MERCY.md';
import MarkdownDoc from '@/components/common/MarkdownDoc';
import { UNO_NO_MERCY } from '@/lib/games/catalog';

export const metadata: Metadata = {
  title: `${UNO_NO_MERCY.label} — Rules | Playing Cards`,
  description: UNO_NO_MERCY.blurb,
};

export default function UnoNoMercyRulesPage() {
  return <MarkdownDoc source={unoNoMercyRules} />;
}
