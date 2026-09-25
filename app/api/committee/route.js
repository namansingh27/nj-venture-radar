import { committeeStartup } from '@/lib/agents';

export const runtime = 'nodejs';
export const maxDuration = 300;

export async function POST(req) {
  try {
    const { id } = await req.json();
    if (!id) return Response.json({ error: 'Missing startup id' }, { status: 400 });
    const row = await committeeStartup(id);
    return Response.json(row);
  } catch (e) {
    return Response.json({ error: e.message }, { status: 500 });
  }
}
