// Step 4: thesis scoring + Grant Cliff for every startup
import { db } from '../lib/supabase.js';
import { scoreStartup } from '../lib/agents.js';
import { inBatches } from '../lib/util.js';
import { spendSummary } from '../lib/claude.js';

const { data: startups, error } = await db().from('startups').select('id, name');
if (error) throw error;
console.log(`Scoring ${startups.length} startups`);
await inBatches(
  startups,
  async (s) => {
    const r = await scoreStartup(s.id);
    console.log(`  ${s.name}: ${r.total}/100, ${r.raise_window}${r.undiscovered ? ', undiscovered' : ''}`);
  },
  { size: 3, delayMs: 3000, label: 'score' }
);
console.log(`Done. Scoring spend ${spendSummary()}. Next: npm run committee`);
