export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Run fn over items in small batches with a pause (Anthropic rate limit lesson: batch 3, 3s delay)
export async function inBatches(items, fn, { size = 3, delayMs = 3000, label = '' } = {}) {
  const results = [];
  for (let i = 0; i < items.length; i += size) {
    const batch = items.slice(i, i + size);
    const out = await Promise.allSettled(batch.map(fn));
    out.forEach((r, j) => {
      if (r.status === 'rejected') console.error(`  ${label} failed for`, batch[j]?.name ?? j, r.reason?.message || r.reason);
    });
    results.push(...out);
    console.log(`  ${label} ${Math.min(i + size, items.length)}/${items.length}`);
    if (i + size < items.length) await sleep(delayMs);
  }
  return results;
}

export function coreName(name = '') {
  return name
    .replace(/[,.]/g, ' ')
    .replace(/\b(incorporated|inc|llc|l l c|corp|corporation|co|ltd|limited|pllc|lp)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export const normName = (name = '') => coreName(name).toLowerCase().replace(/[^a-z0-9 ]/g, '').trim();

export function domainOf(url) {
  if (!url) return null;
  try {
    const u = new URL(url.startsWith('http') ? url : `https://${url}`);
    return u.hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

export const isoDate = (d) => {
  if (!d) return null;
  const s = String(d).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  // "November 3, 2025" style (sbir.gov CSV): build in UTC so the local timezone can't shift the day
  const m = s.match(/^([a-z]+)\.?\s+(\d{1,2}),?\s+(\d{4})$/i);
  const mon = m ? MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) : -1;
  if (mon >= 0) return new Date(Date.UTC(+m[3], mon, +m[2])).toISOString().slice(0, 10);
  const x = new Date(d);
  return isNaN(x) ? null : x.toISOString().slice(0, 10);
};

export const monthsBetween = (a, b) => (b - a) / (1000 * 60 * 60 * 24 * 30.44);
