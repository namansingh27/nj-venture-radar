import { geoMercator, geoPath } from 'd3-geo';
import counties from '@/lib/nj-counties.json';
import { loadBoard, fetchAll } from '@/lib/supabase';
import { WINDOWS } from '@/lib/scoring';

export const dynamic = 'force-dynamic';

const SHADES = ['#dfe5ea', '#b7c4d0', '#8397aa', '#4f6780', '#18293a'];
const SIGNAL_TYPES = ['grant', 'patent', 'hiring', 'funding', 'customer'];

export default async function Ecosystem() {
  const rows = await loadBoard();
  if (!rows.length) {
    return (
      <div className="empty-state">
        <h1>No ecosystem to map yet</h1>
        <p className="lede">This page aggregates scored startups by county and sector. Nothing has been scored.</p>
        <ol>
          <li>Run <code>npm run pipeline</code> to seed and score New Jersey startups, then reload.</li>
          <li>Or add companies by mandate with the <a href="/scout">Scout</a>.</li>
        </ol>
      </div>
    );
  }
  const signals = await fetchAll('signals', 'startup_id, type');

  // County aggregates
  const byCounty = {};
  for (const r of rows) {
    const c = r.county || 'Unknown';
    byCounty[c] ||= { n: 0, sum: 0, soon: 0 };
    byCounty[c].n++;
    byCounty[c].sum += r.score.total;
    if (r.score.raise_window === WINDOWS.soon) byCounty[c].soon++;
  }
  const maxN = Math.max(1, ...Object.values(byCounty).map((c) => c.n));
  const shade = (n) => (n ? SHADES[Math.min(4, Math.ceil((n / maxN) * 4))] : SHADES[0]);

  const W = 420, H = 620;
  const projection = geoMercator().fitSize([W, H], counties);
  const path = geoPath(projection);

  // Sector aggregates
  const sectorOf = Object.fromEntries(rows.map((r) => [r.id, r.sector || 'Other']));
  const bySector = {};
  for (const r of rows) {
    const s = r.sector || 'Other';
    bySector[s] ||= { n: 0, sum: 0, types: {} };
    bySector[s].n++;
    bySector[s].sum += r.score.total;
  }
  for (const sg of signals) {
    const s = sectorOf[sg.startup_id];
    if (!s || !SIGNAL_TYPES.includes(sg.type)) continue;
    bySector[s].types[sg.type] = (bySector[s].types[sg.type] || 0) + 1;
  }
  const sectors = Object.entries(bySector).sort((a, b) => b[1].n - a[1].n);
  const maxSector = Math.max(1, ...sectors.map(([, v]) => v.n));
  const countyRank = Object.entries(byCounty)
    .filter(([c]) => c !== 'Unknown')
    .sort((a, b) => b[1].n - a[1].n || b[1].sum / b[1].n - a[1].sum / a[1].n)
    .slice(0, 6);

  return (
    <>
      <h1>Where New Jersey’s startup momentum is building</h1>
      <p className="lede">
        {rows.length} scored startups across {Object.keys(byCounty).filter((c) => c !== 'Unknown').length} counties and{' '}
        {sectors.length} sectors. Darker counties have more startups showing signals.
      </p>

      <div className="grid2">
        <section className="panel map-wrap" aria-labelledby="map-title">
          <h2 id="map-title">Startups by county</h2>
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Map of New Jersey counties shaded by number of tracked startups">
            {counties.features.map((f) => {
              const c = byCounty[f.properties.name];
              return (
                <path key={f.properties.fips} d={path(f)} fill={shade(c?.n || 0)}>
                  <title>
                    {`${f.properties.name} County: ${c?.n || 0} startups${c ? `, average score ${Math.round(c.sum / c.n)}, ${c.soon} likely raising within 6 months` : ''}`}
                  </title>
                </path>
              );
            })}
          </svg>
          <div className="legend">
            Fewer {SHADES.map((s) => <i key={s} style={{ background: s }} />)} More startups
          </div>
        </section>

        <section className="panel" aria-labelledby="counties-title">
          <h2 id="counties-title">Leading counties</h2>
          <p className="small muted">Select a county to see its startups in the ranked list.</p>
          <div className="table-wrap bare">
            <table>
              <thead><tr><th>County</th><th>Startups</th><th>Avg score</th><th>Raising soon</th></tr></thead>
              <tbody>
                {countyRank.map(([c, v]) => (
                  <tr key={c}><td><a href={`/?county=${encodeURIComponent(c)}`}>{c}</a></td><td className="num">{v.n}</td><td className="num">{Math.round(v.sum / v.n)}</td><td className="num">{v.soon}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section className="section panel" aria-labelledby="sector-title">
        <h2 id="sector-title">Sector clusters</h2>
        {sectors.map(([s, v]) => (
          <div className="hbar" key={s}>
            <span>{s}</span>
            <span className="track"><i style={{ width: `${(100 * v.n) / maxSector}%` }} /></span>
            <span className="small muted num">{v.n}</span>
          </div>
        ))}
      </section>

      <section className="section" aria-labelledby="mix-title">
        <h2 id="mix-title">What each sector’s signals are made of</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Sector</th><th>Avg score</th>
                {SIGNAL_TYPES.map((t) => <th key={t}>{t === 'customer' ? 'Customers' : t[0].toUpperCase() + t.slice(1) + 's'}</th>)}
              </tr>
            </thead>
            <tbody>
              {sectors.map(([s, v]) => (
                <tr key={s}>
                  <td>{s}</td>
                  <td>{Math.round(v.sum / v.n)}</td>
                  {SIGNAL_TYPES.map((t) => <td key={t}>{v.types[t] || 0}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
