// Step 5: AI Investment Committee (Skeptic + Partner) on the top N startups
import { db } from '../lib/supabase.js';
import { committeeStartup } from '../lib/agents.js';
import { inBatches } from '../lib/util.js';
import { spendSummary } from '../lib/claude.js';

const topArg = process.argv.indexOf('--top');
const top = topArg > -1 ? Number(process.argv[topArg + 1]) : 10;
const { data, error } = await db().from('scores').select('startup_id, total, startups(name)').order('total', { ascending: false }).limit(top);
if (error) throw error;
const items = data.map((r) => ({ id: r.startup_id, name: (Array.isArray(r.startups) ? r.startups[0] : r.startups)?.name }));
console.log(`Committee reviewing top ${items.length}`);
await inBatches(
  items,
  async (s) => {
    const r = await committeeStartup(s.id, (e) => console.log(`    [${e.agent}] ${e.text}`));
    console.log(`  ${s.name}: ${r.verdict} | spend so far ${spendSummary()}`);
  },
  { size: 2, delayMs: 3000, label: 'committee' }
);
console.log(`Done. Committee spend ${spendSummary()}.`);
