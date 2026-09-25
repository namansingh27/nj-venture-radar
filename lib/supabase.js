import { createClient } from '@supabase/supabase-js';

// Server-only client (service role). Never import this into a client component.
let _db;
export function db() {
  if (!_db) {
    _db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false },
    });
  }
  return _db;
}

// PostgREST returns one-to-one embeds as an object or a one-item array depending on detection
export const one = (x) => (Array.isArray(x) ? x[0] ?? null : x ?? null);

// Paginate past Supabase's 1,000 row cap
export async function fetchAll(table, select = '*', build = (q) => q) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build(db().from(table).select(select)).range(from, from + 999);
    if (error) throw error;
    out.push(...data);
    if (data.length < 1000) break;
  }
  return out;
}

export async function loadCard(id) {
  const { data: startup, error } = await db()
    .from('startups')
    .select('*, scores(*), committee(*)')
    .eq('id', id)
    .single();
  if (error) throw error;
  const { data: signals } = await db()
    .from('signals')
    .select('*')
    .eq('startup_id', id)
    .order('signal_date', { ascending: false, nullsFirst: false });
  return { ...startup, score: one(startup.scores), committee: one(startup.committee), signals: signals || [] };
}

export async function loadBoard() {
  const rows = await fetchAll('startups', '*, scores(*), committee(*)');
  return rows
    .map((r) => ({ ...r, score: one(r.scores), committee: one(r.committee), scores: undefined }))
    .filter((r) => r.score && r.score.total != null)
    .sort((a, b) => b.score.total - a.score.total);
}

// Replace a startup's signals of the given types (keeps pipeline steps idempotent)
export async function replaceSignals(startupId, types, rows) {
  await db().from('signals').delete().eq('startup_id', startupId).in('type', types);
  const clean = rows.filter((r) => r.source_url);
  if (clean.length) {
    const { error } = await db().from('signals').insert(clean.map((r) => ({ startup_id: startupId, ...r })));
    if (error) throw error;
  }
  return clean.length;
}
