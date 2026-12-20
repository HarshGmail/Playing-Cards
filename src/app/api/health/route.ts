import { success } from '@/lib/api/respond';

export const dynamic = 'force-dynamic';

export function GET() {
  return success({ ok: true });
}
