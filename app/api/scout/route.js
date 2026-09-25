import { runScout } from '@/lib/agents';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

// Streams newline-delimited JSON events so the UI can show each agent step as it happens
export async function POST(req) {
  const { mandate } = await req.json();
  if (!mandate || mandate.trim().length < 8) {
    return Response.json({ error: 'Describe what you are looking for in a sentence.' }, { status: 400 });
  }
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const emit = (e) => {
        try {
          controller.enqueue(enc.encode(JSON.stringify({ t: Date.now(), ...e }) + '\n'));
        } catch {}
      };
      try {
        await runScout(mandate.trim(), emit);
      } catch (e) {
        emit({ agent: 'system', kind: 'error', text: `Scout stopped: ${e.message}` });
        emit({ agent: 'system', kind: 'done', data: { ids: [] } });
      }
      controller.close();
    },
  });
  return new Response(stream, { headers: { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-cache' } });
}
