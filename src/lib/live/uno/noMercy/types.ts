import type { UnoTable } from '../core/types';

export interface NoMercyTable extends UnoTable {
  eliminated: Record<string, string[]>;
  setAside: string[];
}
