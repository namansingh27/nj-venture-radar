'use client';
import { useMemo, useState } from 'react';

const VERDICT = { reach_out: 'Reach out now', watch: 'Watch', pass: 'Pass' };
const uniq = (xs) => [...new Set(xs.filter(Boolean))].sort();

export default function RankedList({ rows, initialCounty = '' }) {
  const [sector, setSector] = useState('');
  const [county, setCounty] = useState(initialCounty);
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

  function clear() {
    setSector('');
    setCounty('');
    setWindowF('');
    setOnlyUndiscovered(false);
  }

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
        <span className="count muted small" aria-live="polite">{shown.length} of {rows.length} shown</span>
      </div>

      <div className="table-wrap">
        <table className="ranked">
          <thead>
            <tr>
              <th className="rank">#</th>
              <th>Startup</th>
              <th className="anchor score">Score</th>
              <th className="anchor">Committee</th>
              <th>Likely raising</th>
              <th className="col-sector">Sector</th>
              <th className="col-county">County</th>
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
                <td className="anchor score">{r.score.total}</td>
                <td className="anchor verdict-cell">
                  {r.committee
                    ? <span className={`lamp ${r.committee.verdict}`}>{VERDICT[r.committee.verdict]}</span>
                    : <span className="lamp none">Not reviewed</span>}
                </td>
                <td>
                  {r.score.raise_window === '0 to 6 months'
                    ? <span className="tag soon">{r.score.raise_window}</span>
                    : <span className="tag plain">{r.score.raise_window}</span>}
                </td>
                <td className="quiet col-sector">{r.sector || 'Unclassified'}</td>
                <td className="quiet col-county">{r.county || 'Unknown'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!shown.length && (
        <div className="none-match">
          <p>No startup matches these filters. Clearing them brings back all {rows.length}.</p>
          <button type="button" className="ghost" onClick={clear}>Clear filters</button>
        </div>
      )}
    </>
  );
}
