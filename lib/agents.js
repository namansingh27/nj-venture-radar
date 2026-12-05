import { db, loadCard, replaceSignals } from './supabase.js';
import { MODELS, askJson, runAgent, webSearch, cleanText } from './claude.js';
import {
  CLASSIFIER_SYSTEM, RESEARCH_SYSTEM, SCORER_SYSTEM, SKEPTIC_SYSTEM, PARTNER_SYSTEM, SCOUT_SYSTEM,
  SECTORS, NJ_COUNTIES,
} from './prompts.js';
import { grantCliff, deductionsFor, clampFactors, totalScore, isUndiscovered } from './scoring.js';
import { searchPool, checkPatents, awardsForFirm } from './sources.js';
import { isoDate } from './util.js';

const today = () => new Date().toISOString().slice(0, 10);

// Compact, prompt-friendly view of a startup card
function cardForPrompt(card) {
  return {
    name: card.name,
    website: card.website,
    city: card.city,
    county: card.county,
    sector: card.sector,
    stage: card.stage,
    last_round_date: card.last_round_date,
    has_institutional_vc: card.has_institutional_vc,
    description: card.description,
    tech_summary: card.tech_summary,
    signals: card.signals.slice(0, 40).map((s) => ({
      type: s.type,
      date: s.signal_date,
      verified: s.verified,
      source_url: s.source_url,
      value: s.value,
    })),
  };
}

/* ---------- Classifier (Haiku): sector, county, one line description ---------- */

export async function classifyStartup(id) {
  const card = await loadCard(id);
  const grants = card.signals.filter((s) => s.type === 'grant').slice(0, 4);
  const hiring = card.signals.find((s) => s.type === 'hiring');
  const prompt = JSON.stringify({
    name: card.name,
    city: card.city,
    website: card.website,
    grant_titles_and_abstracts: grants.map((g) => `${g.value?.title}: ${g.value?.abstract || ''}`),
    job_titles: hiring?.value?.titles || [],
    existing_description: card.description,
  });
  const out = await askJson({ model: MODELS.fast, system: CLASSIFIER_SYSTEM, prompt });
  if (!out) throw new Error(`Classifier returned no JSON for ${card.name}`);
  const update = {
    description: cleanText(out.description) || card.description,
    tech_summary: cleanText(out.tech_summary) || card.tech_summary,
    sector: SECTORS.includes(out.sector) ? out.sector : 'Other',
    county: NJ_COUNTIES.includes(out.county) ? out.county : card.county || 'Unknown',
    commercial_hire: Boolean(out.commercial_hire) || card.commercial_hire,
  };
  await db().from('startups').update(update).eq('id', id);
  return update;
}

/* ---------- Research agent (Sonnet + web search) ---------- */

export async function researchStartup(id, onEvent) {
  const card = await loadCard(id);
  const known = cardForPrompt(card);
  const { json } = await runAgent({
    model: MODELS.smart,
    system: RESEARCH_SYSTEM,
    tools: [webSearch(Number(process.env.RESEARCH_MAX_SEARCHES) || 6)],
    maxTurns: 6,
    onEvent,
    prompt: `Research this New Jersey company. Today is ${today()}.\nKnown data:\n${JSON.stringify(known)}`,
  });
  if (!json) throw new Error(`Research agent returned no JSON for ${card.name}`);

  const rows = [];
  for (const f of json.funding || [])
    rows.push({ type: 'funding', value: f, signal_date: isoDate(f.date), source_url: f.source_url, verified: f.verified !== false });
  for (const f of json.founders || [])
    rows.push({ type: 'team', value: f, signal_date: null, source_url: f.source_url, verified: f.verified !== false });
  for (const c of json.customers || [])
    rows.push({ type: 'customer', value: c, signal_date: isoDate(c.date), source_url: c.source_url, verified: c.verified !== false });
  for (const a of json.accelerators || [])
    rows.push({ type: 'accelerator', value: a, signal_date: a.year ? `${a.year}-01-01` : null, source_url: a.source_url, verified: a.verified !== false });
  for (const n of json.news || [])
    rows.push({ type: 'news', value: n, signal_date: isoDate(n.date), source_url: n.source_url, verified: n.verified !== false });
  for (const p of process.env.PATENTSVIEW_API_KEY ? [] : json.patents || [])
    rows.push({ type: 'patent', value: p, signal_date: isoDate(p.date), source_url: p.source_url, verified: true });

  const hasAtsHiring = card.signals.some((s) => s.type === 'hiring' && s.verified);
  if (!hasAtsHiring && json.careers?.source_url && json.careers.open_roles != null) {
    rows.push({
      type: 'hiring',
      value: { open_roles: json.careers.open_roles, titles: json.careers.titles || [], board: 'Careers page' },
      signal_date: today(),
      source_url: json.careers.source_url,
      verified: false,
    });
  }

  const types = ['funding', 'team', 'customer', 'accelerator', 'news', ...(hasAtsHiring ? [] : ['hiring']), ...(process.env.PATENTSVIEW_API_KEY ? [] : ['patent'])];
  const saved = await replaceSignals(id, types, rows);
  await db()
    .from('startups')
    .update({
      website_live: json.website_live ?? card.website_live,
      stage: json.stage || card.stage,
      has_institutional_vc: Boolean(json.has_institutional_vc),
      last_round_date: isoDate(json.last_round_date),
    })
    .eq('id', id);
  return saved;
}

/* ---------- Thesis scorer (Sonnet, no tools) + Grant Cliff rules ---------- */

export async function scoreStartup(id) {
  const card = await loadCard(id);
  const timing = grantCliff(card, card.signals);
  const ded = deductionsFor(card, card.signals);
  const out = await askJson({
    model: MODELS.smart,
    system: SCORER_SYSTEM,
    maxTokens: 16000,
    prompt: `Today is ${today()}.\nStartup card:\n${JSON.stringify(cardForPrompt(card))}\n\nRaise timing window (computed by rules, explain it in why_now): ${JSON.stringify(timing)}`,
  });
  if (!out) throw new Error(`Scorer returned no JSON for ${card.name}`);

  const factors = clampFactors(out);
  const total = totalScore(factors, ded);
  const reasons = {};
  for (const k of Object.keys(factors)) {
    reasons[k] = { reason: cleanText(out[k]?.reason || ''), source_url: out[k]?.source_url || null };
  }
  reasons.deductions = ded.items;

  const row = {
    startup_id: id,
    ...factors,
    deductions: ded.points,
    total,
    reasons,
    raise_window: timing.window,
    why_now: cleanText(out.why_now || ''),
    grant_end_date: timing.grant_end_date,
    grant_end_estimated: timing.grant_end_estimated,
    timing,
    undiscovered: isUndiscovered(card, card.signals, total),
    updated_at: new Date().toISOString(),
  };
  const { error } = await db().from('scores').upsert(row);
  if (error) throw error;
  return row;
}

/* ---------- AI Investment Committee: Skeptic + Partner ---------- */

export async function skepticReview(card, onEvent) {
  const { json } = await runAgent({
    model: MODELS.smart,
    system: SKEPTIC_SYSTEM,
    tools: [webSearch(5)],
    maxTurns: 6,
    onEvent,
    prompt: `Today is ${today()}. Stress test this startup:\n${JSON.stringify({ ...cardForPrompt(card), score: card.score })}`,
  });
  return json || { risks: [], unverified_claims: [], summary: 'Skeptic returned no result.' };
}

export async function partnerDecision(card, skeptic) {
  const out = await askJson({
    model: MODELS.smart,
    system: PARTNER_SYSTEM,
    maxTokens: 16000,
    prompt: `Startup card:\n${JSON.stringify({ ...cardForPrompt(card), score: card.score })}\n\nSkeptic findings:\n${JSON.stringify(skeptic)}`,
  });
  return out || { verdict: 'watch', rationale: ['Partner returned no result.'], founder_questions: [], intro_email: '' };
}

export async function committeeStartup(id, emit = () => {}) {
  const card = await loadCard(id);
  emit({ agent: 'skeptic', kind: 'step', text: `Stress testing ${card.name}` });
  const skeptic = await skepticReview(card, (e) => emit({ agent: 'skeptic', ...e }));
  const risks = (skeptic.risks || []).map((r) => ({ ...r, text: cleanText(r.text) }));
  emit({ agent: 'skeptic', kind: 'step', text: `${card.name}: ${risks.length} risk(s) flagged. ${cleanText(skeptic.summary || '')}` });

  emit({ agent: 'partner', kind: 'step', text: `Weighing the case for ${card.name}` });
  const p = await partnerDecision(card, { ...skeptic, risks });
  const verdict = ['reach_out', 'watch', 'pass'].includes(p.verdict) ? p.verdict : 'watch';
  const row = {
    startup_id: id,
    verdict,
    rationale: (p.rationale || []).map(cleanText),
    risks,
    founder_questions: (p.founder_questions || []).map(cleanText),
    intro_email: cleanText(p.intro_email || ''),
    created_at: new Date().toISOString(),
  };
  const { error } = await db().from('committee').upsert(row);
  if (error) throw error;
  emit({ agent: 'partner', kind: 'result', text: `${card.name}: ${verdict.replace('_', ' ')}`, data: { id, verdict } });
  return row;
}

/* ---------- Scout: mandate in, scored and judged startups out ---------- */

export async function runScout(mandate, emit) {
  const { data: existing } = await db().from('startups').select('name');
  const exclude = (existing || []).map((r) => r.name);
  let toolCalls = 0;
  const budget = () => (++toolCalls > 15 ? { error: 'Tool budget used up. Give your final answer now.' } : null);

  emit({ agent: 'scout', kind: 'step', text: `Mandate received: "${mandate}"` });
  const { json } = await runAgent({
    model: MODELS.smart,
    system: SCOUT_SYSTEM,
    tools: [
      {
        name: 'query_sbir',
        description: 'Search federal SBIR/STTR awards to New Jersey companies by keyword. Returns companies with award titles, phases, dates and source links. Companies already tracked are excluded.',
        input_schema: {
          type: 'object',
          properties: {
            keyword: { type: 'string', description: 'Technology or market keywords, e.g. "battery electrolyte"' },
            min_year: { type: 'integer', description: 'Earliest award year, default 2021' },
          },
          required: ['keyword'],
        },
      },
      {
        name: 'check_patents',
        description: 'Count granted US patents assigned to a company and list the most recent ones.',
        input_schema: { type: 'object', properties: { company_name: { type: 'string' } }, required: ['company_name'] },
      },
      webSearch(8),
    ],
    handlers: {
      query_sbir: async (input) => budget() || searchPool({ ...input, exclude }),
      check_patents: async ({ company_name }) => budget() || checkPatents(company_name),
    },
    maxTurns: 10,
    onEvent: (e) => emit({ agent: 'scout', ...e }),
    prompt: `Today is ${today()}. Partner mandate: ${mandate}\nAlready tracked (do not return these): ${exclude.slice(0, 200).join('; ')}`,
  });

  const candidates = (json?.candidates || []).filter((c) => c?.name).slice(0, 3);
  if (!candidates.length) {
    emit({ agent: 'scout', kind: 'error', text: 'No new companies matched this mandate. Try broader keywords.' });
    emit({ agent: 'system', kind: 'done', data: { ids: [] } });
    return [];
  }

  const ids = await Promise.all(
    candidates.map(async (c) => {
      const { data: row, error } = await db()
        .from('startups')
        .upsert(
          {
            name: c.name,
            website: c.website || null,
            city: c.city || null,
            stage: c.stage || 'Unknown',
            has_institutional_vc: Boolean(c.has_institutional_vc),
            description: cleanText(c.why_it_fits || ''),
            discovered_by: 'scout',
          },
          { onConflict: 'name' }
        )
        .select('id')
        .single();
      if (error) throw error;
      const id = row.id;

      const sigs = (c.signals || []).map((s) => ({
        type: s.type || 'news',
        value: { summary: cleanText(s.summary) },
        signal_date: isoDate(s.date),
        source_url: s.source_url,
        verified: s.verified !== false,
      }));
      // Attach real SBIR award records for this firm from the pool (verified)
      for (const a of awardsForFirm(c.name).slice(0, 5)) {
        sigs.push({
          type: 'grant',
          value: { title: a.title, agency: a.agency, phase: a.phase, program: a.program, amount: a.amount, award_date: a.award_date, end_date: a.end_date, abstract: a.abstract },
          signal_date: a.award_date,
          source_url: a.source_url,
          verified: true,
        });
      }
      await replaceSignals(id, ['grant', 'patent', 'hiring', 'funding', 'customer', 'team', 'news', 'accelerator'], sigs);
      emit({ agent: 'scout', kind: 'candidate', text: `Found ${c.name} (${c.city || 'NJ'}): ${cleanText(c.why_it_fits || '')}`, data: { id, name: c.name } });

      await classifyStartup(id);
      const score = await scoreStartup(id);
      emit({ agent: 'scout', kind: 'step', text: `${c.name} scored ${score.total}/100, raise window ${score.raise_window}`, data: { id, total: score.total } });
      return id;
    })
  );

  await Promise.all(ids.map((id) => committeeStartup(id, emit)));
  emit({ agent: 'system', kind: 'done', text: 'Committee finished.', data: { ids } });
  return ids;
}
