import type { Metadata } from 'next';
import unoRules from '../../../../docs/UNO.md';
import MarkdownDoc from '@/components/common/MarkdownDoc';
import { UNO_CLASSIC } from '@/lib/games/catalog';

export const metadata: Metadata = {
  title: `${UNO_CLASSIC.label} — Rules | Playing Cards`,
  description: UNO_CLASSIC.blurb,
};

export default function UnoRulesPage() {
  return <MarkdownDoc source={unoRules} />;
}
