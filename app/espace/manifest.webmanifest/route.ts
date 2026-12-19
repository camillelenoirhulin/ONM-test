import { manifest } from '@/lib/manifest';

export const dynamic = 'force-dynamic';

export async function GET() {
  return manifest('/espace');
}
