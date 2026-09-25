import { WEIGHTS } from './prompts.js';
import { monthsBetween } from './util.js';

export const WINDOWS = { soon: '0 to 6 months', mid: '6 to 12 months', later: '12+ months' };

/**
 * Grant Cliff: predicts raise timing from federal grant end dates, hiring and time since last round.
 * Rules (from the PRD) keep the window auditable; Claude only writes the explanation sentence.
 */
export function grantCliff(startup, signals, today = new Date()) {
  const grants = signals.filter((s) => s.type === 'grant');
  let end = null;
  let estimated = false;
  for (const g of grants) {
    const v = g.value || {};
    let e = v.end_date ? new Date(v.end_date) : null;
    let est = false;
    if (!e && v.award_date) {
      // Estimate from phase: Phase I ~ 12 months, Phase II ~ 24 months
      const months = /II/.test(v.phase || '') ? 24 : 12;
      e = new Date(v.award_date);
      e.setMonth(e.getMonth() + months);
      est = true;
    }
    if (e && !isNaN(e) && (!end || e > end)) {
      end = e;
      estimated = est;
    }
  }

  const hiring = signals.filter((s) => s.type === 'hiring');
  const openRoles = Math.max(0, ...hiring.map((h) => Number(h.value?.open_roles) || 0));
  const commercialRoles = Math.max(0, ...hiring.map((h) => Number(h.value?.commercial_roles) || 0));
  const hiringSurge = openRoles >= 5;
  const commercialHire = Boolean(startup.commercial_hire) || commercialRoles > 0;
  const monthsToEnd = end ? Math.round(monthsBetween(today, end) * 10) / 10 : null;
  const monthsSinceRound = startup.last_round_date
    ? Math.round(monthsBetween(new Date(startup.last_round_date), today) * 10) / 10
    : null;
  const phaseII = grants.some((g) => /II/.test(g.value?.phase || ''));

  let window = WINDOWS.later;
  const cliffNear = monthsToEnd != null && monthsToEnd <= 6 && monthsToEnd >= -6;
  const pressure = hiringSurge || commercialHire || (monthsSinceRound != null && monthsSinceRound >= 18);

  if (monthsSinceRound != null && monthsSinceRound < 12) window = WINDOWS.later;
  else if (cliffNear && pressure) window = WINDOWS.soon;
  else if (
    (monthsToEnd != null && monthsToEnd > 6 && monthsToEnd <= 12) ||
    (monthsSinceRound != null && monthsSinceRound >= 12 && monthsSinceRound < 18 && openRoles > 0) ||
    cliffNear
  )
    window = WINDOWS.mid;

  return {
    window,
    grant_end_date: end ? end.toISOString().slice(0, 10) : null,
    grant_end_estimated: estimated,
    months_to_grant_end: monthsToEnd,
    months_since_round: monthsSinceRound,
    open_roles: openRoles,
    hiring_surge: hiringSurge,
    commercial_hire: commercialHire,
    phase_ii: phaseII,
  };
}

export function deductionsFor(startup, signals, today = new Date()) {
  const items = [];
  if (startup.website_live === false) items.push({ points: 15, reason: 'Website down or unreachable' });

  const recent = signals.some((s) => s.signal_date && monthsBetween(new Date(s.signal_date), today) <= 12);
  if (!recent) items.push({ points: 10, reason: 'No dated activity in the last 12 months' });

  const hiring = signals.filter((s) => s.type === 'hiring');
  if (hiring.length && hiring.every((h) => h.value?.stale)) items.push({ points: 5, reason: 'All job listings older than 90 days' });

  const types = new Set(signals.map((s) => s.type).filter((t) => t !== 'team'));
  const cap = types.size < 2 ? 50 : 100;
  return { items, points: items.reduce((a, b) => a + b.points, 0), cap, signal_types: types.size };
}

export function clampFactors(raw) {
  const out = {};
  for (const [k, max] of Object.entries(WEIGHTS)) {
    const v = Math.round(Number(raw?.[k]?.score) || 0);
    out[k] = Math.max(0, Math.min(max, v));
  }
  return out;
}

export function totalScore(factors, deductions) {
  const sum = Object.values(factors).reduce((a, b) => a + b, 0);
  return Math.max(0, Math.min(deductions.cap, sum - deductions.points));
}

export function isUndiscovered(startup, signals, total) {
  const hasMoat = signals.some((s) => s.type === 'grant' || s.type === 'patent');
  return total >= 60 && hasMoat && !startup.has_institutional_vc;
}
