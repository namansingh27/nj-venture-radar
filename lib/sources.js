import fs from 'node:fs';
import path from 'node:path';
import { sleep, coreName, normName, domainOf, isoDate } from './util.js';

/* ---------------- SBIR.gov ---------------- */

const SBIR_API = 'https://api.www.sbir.gov/public/api/awards';
export const POOL_PATH = path.join(process.cwd(), 'data', 'nj_awards.json');

// Pull one award year, page by page. State filtering happens client side.
export async function fetchSbirYear(year, log = console.log) {
  const out = [];
  const rows = 400;
  for (let start = 0; start < 30000; start += rows) {
    const url = `${SBIR_API}?year=${year}&state=NJ&rows=${rows}&start=${start}&format=json`;
    const res = await fetch(url, { signal: AbortSignal.timeout(60000) });
    if (!res.ok) throw new Error(`SBIR API ${res.status} for ${url}`);
    const page = await res.json();
    if (!Array.isArray(page) || page.length === 0) break;
    out.push(...page);
    log(`  SBIR ${year}: ${out.length} awards fetched`);
    if (page.length < rows) break;
    await sleep(1200);
  }
  return out;
}

const pick = (o, ...keys) => {
  for (const k of keys) if (o[k] != null && o[k] !== '') return o[k];
  return null;
};

export function awardSourceUrl(link, firm) {
  if (link && /^https?:/i.test(link)) return link;
  if (link) return `https://www.sbir.gov${link.startsWith('/') ? '' : '/'}${link}`;
  return `https://www.sbir.gov/awards?keywords=${encodeURIComponent(firm || '')}`;
}

// Works for both API JSON and CSV export rows (keys normalized to snake_case)
export function normalizeAward(raw) {
  const a = {};
  for (const [k, v] of Object.entries(raw)) {
    const key = k.trim().replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase().replace(/[^a-z0-9]+/g, '_');
    a[key] = v;
  }
  const firm = pick(a, 'firm', 'company', 'company_name');
  // Drop www./ww./wwww. prefixes, default to https, reject values with no domain
  let website = String(pick(a, 'company_url', 'company_website', 'website') ?? '').trim()
    .replace(/^(https?:\/\/)?w{2,}\./i, '$1');
  if (website && !/^https?:\/\//i.test(website)) website = `https://${website}`;
  if (!website.includes('.')) website = null;
  return {
    firm,
    title: pick(a, 'award_title', 'title'),
    agency: pick(a, 'agency'),
    phase: pick(a, 'phase'),
    program: pick(a, 'program'),
    award_date: isoDate(pick(a, 'proposal_award_date', 'award_date')),
    end_date: isoDate(pick(a, 'contract_end_date')),
    year: Number(pick(a, 'award_year', 'year')) || null,
    amount: Number(String(pick(a, 'award_amount') ?? '').replace(/[$,]/g, '')) || null,
    employees: Number(pick(a, 'number_employees', 'number_of_employees')) || null,
    website,
    city: pick(a, 'city'),
    state: pick(a, 'state'),
    zip: pick(a, 'zip', 'zip_code'),
    abstract: String(pick(a, 'abstract') ?? '').slice(0, 700),
    source_url: awardSourceUrl(pick(a, 'award_link', 'link'), firm),
  };
}

// Minimal CSV parser that handles quoted fields with commas and newlines
export function parseCsv(text) {
  const rows = [];
  let row = [], field = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const [header, ...body] = rows.filter((r) => r.length > 1);
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i]])));
}

let _pool;
export function loadPool() {
  if (_pool) return _pool;
  try {
    _pool = JSON.parse(fs.readFileSync(POOL_PATH, 'utf8'));
  } catch {
    _pool = [];
  }
  return _pool;
}

// Scout tool: keyword search over the cached NJ award pool
export function searchPool({ keyword = '', min_year = 2021, exclude = [] }) {
  const words = keyword.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2);
  const ex = new Set(exclude.map(normName));
  const byFirm = new Map();
  for (const a of loadPool()) {
    if (!a.firm || (a.year && a.year < min_year) || ex.has(normName(a.firm))) continue;
    const hay = `${a.title} ${a.abstract}`.toLowerCase();
    const hits = words.filter((w) => hay.includes(w)).length;
    if (!hits) continue;
    const key = normName(a.firm);
    const cur = byFirm.get(key) || { firm: a.firm, city: a.city, website: a.website, hits: 0, awards: [] };
    cur.hits = Math.max(cur.hits, hits);
    cur.awards.push({ title: a.title, agency: a.agency, phase: a.phase, year: a.year, end_date: a.end_date, source_url: a.source_url });
    byFirm.set(key, cur);
  }
  return [...byFirm.values()]
    .sort((a, b) => b.hits - a.hits || b.awards.length - a.awards.length)
    .slice(0, 12)
    .map((f) => ({ ...f, awards: f.awards.slice(0, 3) }));
}

export function awardsForFirm(name) {
  const key = normName(name);
  return loadPool().filter((a) => normName(a.firm) === key);
}

/* ---------------- PatentsView ---------------- */

export async function checkPatents(companyName) {
  const key = process.env.PATENTSVIEW_API_KEY;
  if (!key) return { skipped: 'PATENTSVIEW_API_KEY not set', count: 0, patents: [] };
  const body = {
    q: { _contains: { 'assignees.assignee_organization': coreName(companyName) } },
    f: ['patent_id', 'patent_title', 'patent_date'],
    s: [{ patent_date: 'desc' }],
    o: { size: 25 },
  };
  const res = await fetch('https://search.patentsview.org/api/v1/patent/', {
    method: 'POST',
    headers: { 'X-Api-Key': key, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) return { error: `PatentsView ${res.status}`, count: 0, patents: [] };
  const data = await res.json();
  const patents = (data.patents || []).map((p) => ({
    id: p.patent_id,
    title: p.patent_title,
    date: p.patent_date,
    url: `https://patents.google.com/patent/US${p.patent_id}`,
  }));
  return { count: data.total_hits ?? patents.length, patents };
}

/* ---------------- ATS job boards (StartupHub pattern) ---------------- */

const COMMERCIAL = /sales|business development|account (executive|manager)|customer success|commercial|partnership|marketing|go.to.market|revenue/i;

function slugCandidates(name, website) {
  const core = coreName(name).toLowerCase().replace(/[^a-z0-9 ]/g, '');
  const set = new Set([core.replace(/ /g, ''), core.replace(/ /g, '-')]);
  const d = domainOf(website);
  if (d) set.add(d.split('.')[0]);
  return [...set].filter(Boolean).slice(0, 3);
}

async function getJson(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function findJobs(name, website) {
  for (const slug of slugCandidates(name, website)) {
    const gh = await getJson(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs`);
    if (gh?.jobs?.length) {
      return summarizeJobs('Greenhouse', `https://boards.greenhouse.io/${slug}`,
        gh.jobs.map((j) => ({ title: j.title, updated: j.updated_at })));
    }
    const ash = await getJson(`https://api.ashbyhq.com/posting-api/job-board/${slug}`);
    if (ash?.jobs?.length) {
      return summarizeJobs('Ashby', `https://jobs.ashbyhq.com/${slug}`,
        ash.jobs.map((j) => ({ title: j.title, updated: j.publishedAt })));
    }
    const lev = await getJson(`https://api.lever.co/v0/postings/${slug}?mode=json`);
    if (Array.isArray(lev) && lev.length) {
      return summarizeJobs('Lever', `https://jobs.lever.co/${slug}`,
        lev.map((j) => ({ title: j.text, updated: j.createdAt ? new Date(j.createdAt).toISOString() : null })));
    }
  }
  return null;
}

function summarizeJobs(board, url, jobs) {
  const now = Date.now();
  const fresh = jobs.filter((j) => j.updated && now - new Date(j.updated) < 90 * 864e5);
  return {
    board,
    url,
    open_roles: jobs.length,
    commercial_roles: jobs.filter((j) => COMMERCIAL.test(j.title || '')).length,
    titles: jobs.slice(0, 15).map((j) => j.title),
    stale: jobs.length > 0 && fresh.length === 0,
  };
}

export const isCommercialTitle = (t) => COMMERCIAL.test(t || '');
