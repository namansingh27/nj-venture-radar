'use client';
import { useMemo, useState } from 'react';

const VERDICT = { reach_out: 'Reach out now', watch: 'Watch', pass: 'Pass' };
const uniq = (xs) => [...new Set(xs.filter(Boolean))].sort();

export default function RankedList({ rows }) {
  const [sector, setSector] = useState('');
  const [county, setCounty] = useState('');
  const [windowF, setWindowF] = useState('');
  const [onlyUndiscovered, setOnlyUndiscovered] = useState(false);

  const sectors = useMemo(() => uniq(rows.map((r) => r.sector)), [rows]);
  const counties = useMemo(() => uniq(rows.map((r) => r.county)), [rows]);
  const windows = useMemo(() => uniq(rows.map((r) => r.score.raise_window)), [rows]);

  const shown = rows.filter(
    (r) =>
      (!sector || r.sector === sector) &&
      (!county || r.county === county) &&
      (!windowF || r.score.raise_window === windowF) &&
      (!onlyUndiscovered || r.score.undiscovered)
  );

  return (
    <>
      <div className="filters">
        <label>
          Sector
          <select value={sector} onChange={(e) => setSector(e.target.value)}>
            <option value="">All sectors</option>
            {sectors.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        <label>
          County
          <select value={county} onChange={(e) => setCounty(e.target.value)}>
            <option value="">All counties</option>
            {counties.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        <label>
          Likely raising
          <select value={windowF} onChange={(e) => setWindowF(e.target.value)}>
            <option value="">Any time</option>
            {windows.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        <label className="toggle">
          <input type="checkbox" checked={onlyUndiscovered} onChange={(e) => setOnlyUndiscovered(e.target.checked)} />
          Only undiscovered (grants or patents, no VC yet)
        </label>
        <span className="muted small" style={{ paddingBottom: 8 }}>{shown.length} shown</span>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Startup</th>
              <th>Sector</th>
              <th>County</th>
              <th>Score</th>
              <th>Likely raising</th>
              <th>Committee</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r, i) => (
              <tr key={r.id}>
                <td className="rank">{i + 1}</td>
                <td>
                  <a className="co" href={`/startup/${r.id}`}>{r.name}</a>{' '}
                  {r.discovered_by === 'scout' && <span className="tag scout">Found by Scout</span>}{' '}
                  {r.score.undiscovered && <span className="tag">Undiscovered</span>}
                  <div className="desc">{r.description}</div>
                </td>
                <td>{r.sector || 'Unclassified'}</td>
                <td>{r.county || 'Unknown'}</td>
                <td className="score">{r.score.total}</td>
                <td>
                  <span className={`tag ${r.score.raise_window === '0 to 6 months' ? 'soon' : ''}`}>{r.score.raise_window}</span>
                </td>
                <td>{r.committee ? <span className={`tag ${r.committee.verdict}`}>{VERDICT[r.committee.verdict]}</span> : <span className="muted small">Not reviewed</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!shown.length && <p className="muted">No startups match these filters. Clear a filter to see more.</p>}
    </>
  );
}
