// Step 3: research agent (Sonnet + web search) for funding, team, customers, news
// Set RESEARCH_MAX_SEARCHES (default 6) to cap web searches per startup and save credits.
import { db } from '../lib/supabase.js';
import { researchStartup } from '../lib/agents.js';
import { inBatches } from '../lib/util.js';
import { spendSummary } from '../lib/claude.js';

const limitArg = process.argv.indexOf('--limit');
const limit = limitArg > -1 ? Number(process.argv[limitArg + 1]) : 1000;
const { data: startups, error } = await db().from('startups').select('id, name').eq('discovered_by', 'seed').limit(limit);
if (error) throw error;
console.log(`Researching ${startups.length} startups`);
await inBatches(
  startups,
  async (s) => {
    const n = await researchStartup(s.id, (e) => console.log(`    [${s.name}] ${e.text}`));
    console.log(`  ${s.name}: ${n} cited signals saved | spend so far ${spendSummary()}`);
  },
  { size: 3, delayMs: 3000, label: 'research' }
);
console.log(`Done. Research spend ${spendSummary()}. Next: npm run score`);
