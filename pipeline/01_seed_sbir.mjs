// Step 1: pull NJ SBIR/STTR awards, save the award pool, seed the top startups.
// Usage: npm run seed -- --years 2022,2023,2024,2025,2026 --limit 40
//        npm run seed -- --csv data/sbir_nj_export.csv     (fallback if the SBIR API is down)
import fs from 'node:fs';
import { db, replaceSignals } from '../lib/supabase.js';
import { fetchSbirYear, normalizeAward, parseCsv, POOL_PATH } from '../lib/sources.js';
import { normName } from '../lib/util.js';

const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : def;
};
const years = arg('years', '2022,2023,2024,2025,2026').split(',').map(Number);
const limit = Number(arg('limit', 40));
const csv = arg('csv', null);

let raw = [];
if (csv) {
  console.log(`Loading SBIR CSV export from ${csv}`);
  raw = parseCsv(fs.readFileSync(csv, 'utf8'));
} else {
  for (const y of years) {
    try {
      raw.push(...(await fetchSbirYear(y)));
    } catch (e) {
      console.error(`SBIR API failed for ${y}: ${e.message}`);
      console.error('Fallback: export NJ awards as CSV from sbir.gov/awards and rerun with --csv <file>');
    }
  }
}

const awards = raw.map(normalizeAward).filter((a) => a.firm && (a.state || '').toUpperCase().startsWith('NJ'));
fs.mkdirSync('data', { recursive: true });
fs.writeFileSync(POOL_PATH, JSON.stringify(awards));
console.log(`Saved ${awards.length} NJ awards to ${POOL_PATH}`);
if (!awards.length) process.exit(1);

// Group by firm and rank: Phase II counts most, then recency and award count; prefer small firms with websites
const firms = new Map();
for (const a of awards) {
  const k = normName(a.firm);
  const f = firms.get(k) || { name: a.firm, website: a.website, city: a.city, awards: [], employees: a.employees };
  f.awards.push(a);
  f.website ||= a.website;
  f.employees = Math.max(f.employees || 0, a.employees || 0);
  firms.set(k, f);
}
const now = new Date().getFullYear();
const ranked = [...firms.values()]
  .filter((f) => !f.employees || f.employees <= 250)
  .map((f) => {
    const phase2 = f.awards.filter((a) => /II/.test(a.phase || '')).length;
    const latest = Math.max(...f.awards.map((a) => a.year || 0));
    const rank = phase2 * 3 + f.awards.length + (latest >= now - 1 ? 4 : 0) + (f.website ? 3 : 0);
    return { ...f, rank };
  })
  .sort((a, b) => b.rank - a.rank)
  .slice(0, limit);

console.log(`Seeding ${ranked.length} startups`);
for (const f of ranked) {
  const { data, error } = await db()
    .from('startups')
    .upsert(
      { name: f.name, website: f.website || null, city: f.city || null, discovered_by: 'seed' },
      { onConflict: 'name' }
    )
    .select('id')
    .single();
  if (error) throw error;
  const rows = f.awards
    .sort((a, b) => (b.award_date || '').localeCompare(a.award_date || ''))
    .slice(0, 8)
    .map((a) => ({
      type: 'grant',
      value: { title: a.title, agency: a.agency, phase: a.phase, program: a.program, amount: a.amount, award_date: a.award_date, end_date: a.end_date, abstract: a.abstract },
      signal_date: a.award_date,
      source_url: a.source_url,
      verified: true,
    }));
  await replaceSignals(data.id, ['grant'], rows);
  console.log(`  ${f.name}: ${rows.length} awards`);
}
console.log('Done. Next: npm run signals');
