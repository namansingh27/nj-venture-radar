import { loadCard } from '@/lib/supabase';
import { WEIGHTS } from '@/lib/prompts';
import CopyButton from '../../components/CopyButton';
import RunCommittee from '../../components/RunCommittee';

export const dynamic = 'force-dynamic';

const LABELS = { moat: 'Moat', revenue_path: 'Path to revenue', momentum: 'Momentum', team: 'Team', stage_fit: 'Stage fit' };
const VERDICT = { reach_out: 'Reach out now', watch: 'Watch', pass: 'Pass' };

function describe(s) {
  const v = s.value || {};
  switch (s.type) {
    case 'grant': return `${v.agency || ''} ${v.program || 'SBIR'} ${v.phase || ''}: ${v.title || ''}`.trim();
    case 'patent': return v.title || v.summary;
    case 'hiring': return `${v.open_roles ?? '?'} open roles${v.board ? ` on ${v.board}` : ''}${v.commercial_roles ? `, ${v.commercial_roles} commercial` : ''}`;
    case 'funding': return [v.round, v.amount, v.investors?.length ? `from ${v.investors.join(', ')}` : ''].filter(Boolean).join(' ') || v.summary;
    case 'team': return v.name ? `${v.name}: ${v.background || ''}` : v.summary;
    case 'customer': return v.name ? `${v.name}: ${v.detail || ''}` : v.summary;
    case 'accelerator': return v.name ? `${v.name}${v.year ? ` (${v.year})` : ''}` : v.summary;
    case 'news': return v.headline || v.summary;
    default: return v.summary || JSON.stringify(v);
  }
}

export default async function StartupPage({ params }) {
  const { id } = await params;
  const c = await loadCard(id);
  const s = c.score;
  const t = s?.timing || {};
  const k = c.committee;

  return (
    <>
      <p className="small"><a href="/">Back to ranked startups</a></p>
      <div className="card-head">
        <div>
          <h1>{c.name}</h1>
          <p className="lede">{c.description}</p>
          <div className="meta">
            {c.sector && <span className="tag">{c.sector}</span>}
            <span className="tag">{c.county && c.county !== 'Unknown' ? `${c.county} County` : c.city || 'New Jersey'}</span>
            <span className="tag">Stage: {c.stage || 'Unknown'}</span>
            <span className="tag">{c.has_institutional_vc ? 'VC backed' : 'No institutional VC found'}</span>
            {c.discovered_by === 'scout' && <span className="tag scout">Found by Scout</span>}
            {c.website && <a className="small" href={c.website.startsWith('http') ? c.website : `https://${c.website}`} target="_blank" rel="noreferrer">Website</a>}
          </div>
        </div>
        {s && <div className="bigscore" aria-label={`Score ${s.total} out of 100`}>{s.total}<span>/100</span></div>}
      </div>

      <div className="grid2">
        <section className="panel" aria-labelledby="fit">
          <h2 id="fit">Thesis fit</h2>
          {s ? (
            <>
              {Object.entries(LABELS).map(([key, label]) => (
                <div className="factor" key={key}>
                  <div className="factor-top"><span>{label}</span><span>{s[key]} / {WEIGHTS[key]}</span></div>
                  <div className="bar"><i style={{ width: `${(100 * s[key]) / WEIGHTS[key]}%` }} /></div>
                  <p>
                    {s.reasons?.[key]?.reason}{' '}
                    {s.reasons?.[key]?.source_url && <a href={s.reasons[key].source_url} target="_blank" rel="noreferrer">Source</a>}
                  </p>
                </div>
              ))}
              {s.reasons?.deductions?.length > 0 && (
                <p className="small muted">Deductions: {s.reasons.deductions.map((d) => `${d.reason} (minus ${d.points})`).join('; ')}</p>
              )}
            </>
          ) : (
            <p className="muted">Not scored yet. Run npm run score.</p>
          )}
        </section>

        <div style={{ display: 'grid', gap: 24, alignContent: 'start' }}>
          {s && (
            <section className="panel cliff" aria-labelledby="timing">
              <h3 id="timing">Grant Cliff: likely raising</h3>
              <div className="when">{s.raise_window}</div>
              <p>{s.why_now}</p>
              <ul className="plain small">
                {s.grant_end_date && (
                  <li>Federal grant ends {s.grant_end_date}{s.grant_end_estimated ? ' (est. from award date and phase)' : ''}{t.months_to_grant_end != null ? `, ${t.months_to_grant_end} months from today` : ''}</li>
                )}
                {t.months_since_round != null && <li>{t.months_since_round} months since last funding round</li>}
                <li>{t.open_roles || 0} open roles{t.hiring_surge ? ', hiring surge' : ''}{t.commercial_hire ? ', commercial hires underway' : ''}</li>
              </ul>
            </section>
          )}

          <section className="panel" aria-labelledby="committee">
            <h3 id="committee">Investment committee</h3>
            {k ? (
              <>
                <div className={`verdict ${k.verdict}`}>{VERDICT[k.verdict]}</div>
                <ul className="plain">{(k.rationale || []).map((r, i) => <li key={i}>{r}</li>)}</ul>
                <h3 style={{ marginTop: 16 }}>Skeptic’s risks</h3>
                <ul className="plain">
                  {(k.risks || []).length ? k.risks.map((r, i) => (
                    <li key={i}>
                      <span className={`sev ${r.severity}`}>{r.severity}</span>{r.text}{' '}
                      {r.source_url && <a href={r.source_url} target="_blank" rel="noreferrer">Source</a>}
                    </li>
                  )) : <li className="muted">No material risks found.</li>}
                </ul>
                <h3 style={{ marginTop: 16 }}>Ask the founder</h3>
                <ul className="plain">{(k.founder_questions || []).map((q, i) => <li key={i}>{q}</li>)}</ul>
                {k.intro_email && (
                  <>
                    <h3 style={{ marginTop: 16 }}>Draft intro email</h3>
                    <p className="email">{k.intro_email}</p>
                    <div style={{ marginTop: 8 }}><CopyButton text={k.intro_email} /></div>
                  </>
                )}
              </>
            ) : (
              <RunCommittee id={c.id} />
            )}
          </section>
        </div>
      </div>

      <section className="section" aria-labelledby="signals">
        <h2 id="signals">Signals and sources</h2>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Date</th><th>Type</th><th>Detail</th><th>Evidence</th><th>Source</th></tr></thead>
            <tbody>
              {c.signals.map((sg) => (
                <tr key={sg.id}>
                  <td className="small">{sg.signal_date || 'Undated'}</td>
                  <td>{sg.type}</td>
                  <td className="small">{describe(sg)}</td>
                  <td>{sg.verified ? <span className="tag">Verified</span> : <span className="tag claimed">Claimed</span>}</td>
                  <td><a className="small" href={sg.source_url} target="_blank" rel="noreferrer">Open</a></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
