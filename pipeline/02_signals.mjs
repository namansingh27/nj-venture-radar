// Step 2: patents + ATS hiring signals, then Haiku classification (sector, county, description)
import { db, replaceSignals } from '../lib/supabase.js';
import { checkPatents, findJobs } from '../lib/sources.js';
import { classifyStartup } from '../lib/agents.js';
import { inBatches } from '../lib/util.js';

const { data: startups, error } = await db().from('startups').select('id, name, website');
if (error) throw error;
console.log(`Collecting signals for ${startups.length} startups`);
const today = new Date().toISOString().slice(0, 10);

await inBatches(
  startups,
  async (s) => {
    const pat = await checkPatents(s.name);
    const patentRows = (pat.patents || []).slice(0, 10).map((p) => ({
      type: 'patent',
      value: { title: p.title, patent_id: p.id, total_for_company: pat.count },
      signal_date: p.date,
      source_url: p.url,
      verified: true,
    }));
    if (!pat.skipped) await replaceSignals(s.id, ['patent'], patentRows);

    const jobs = await findJobs(s.name, s.website);
    if (jobs) {
      await replaceSignals(s.id, ['hiring'], [
        { type: 'hiring', value: jobs, signal_date: today, source_url: jobs.url, verified: true },
      ]);
    }
    await classifyStartup(s.id);
    console.log(`  ${s.name}: ${patentRows.length} patents, ${jobs ? jobs.open_roles + ' roles on ' + jobs.board : 'no ATS board'}`);
  },
  { size: 3, delayMs: 3000, label: 'signals' }
);
console.log('Done. Next: npm run research');
