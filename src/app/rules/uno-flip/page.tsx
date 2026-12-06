import type { Metadata } from 'next';
import unoFlipRules from '../../../../docs/UNO_FLIP.md';
import MarkdownDoc from '@/components/common/MarkdownDoc';
import { UNO_FLIP } from '@/lib/games/catalog';

export const metadata: Metadata = {
  title: `${UNO_FLIP.label} — Rules | Playing Cards`,
  description: UNO_FLIP.blurb,
};

export default function UnoFlipRulesPage() {
  return <MarkdownDoc source={unoFlipRules} />;
}
