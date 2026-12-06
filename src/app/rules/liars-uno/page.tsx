import type { Metadata } from 'next';
import liarsUnoRules from '../../../../docs/LIARS_UNO.md';
import MarkdownDoc from '@/components/common/MarkdownDoc';
import { LIARS_UNO } from '@/lib/games/catalog';

export const metadata: Metadata = {
  title: `${LIARS_UNO.label} — Rules | Playing Cards`,
  description: LIARS_UNO.blurb,
};

export default function LiarsUnoRulesPage() {
  return <MarkdownDoc source={liarsUnoRules} />;
}
