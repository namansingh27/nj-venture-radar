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

const linkedinUrl = (name, company) =>
  `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(`${name} ${company}`)}`;

// Score as an instrument reading: scale of sleepers, a needle, and the committee's lamp set
function Reading({ total, verdict }) {
  const lamps = [['go', 'reach_out'], ['watch', 'watch'], ['stop', 'pass']];
  return (
    <div className="reading" role="img" aria-label={`Thesis fit ${total} out of 100. Committee: ${verdict ? VERDICT[verdict] : 'not reviewed'}.`}>
      <div className="reading-top">
        <div className="reading-num">{total}<span>/100</span></div>
        <div className="reading-cap">Thesis fit<br />against 1435’s mandate</div>
      </div>
      <div className="scale" aria-hidden="true">
        <span className="run" style={{ width: `${total}%` }} />
        {Array.from({ length: 21 }, (_, i) => <span key={i} className={`sleeper${i % 5 === 0 ? ' major' : ''}`} />)}
        <span className="needle" style={{ left: `${total}%` }} />
      </div>
      <div className="scale-labels" aria-hidden="true"><span>0</span><span>25</span><span>50</span><span>75</span><span>100</span></div>
      <div className="lamps" aria-hidden="true">
        <span className="set">{lamps.map(([cls, v]) => <i key={v} className={`${cls}${verdict === v ? ' on' : ''}`} />)}</span>
        {verdict ? <span>Committee: <strong>{VERDICT[verdict]}</strong></span> : <span>Committee has not reviewed</span>}
      </div>
    </div>
  );
}

export default async function StartupPage({ params }) {
  const { id } = await params;
  const c = await loadCard(id);
  const s = c.score;
  const t = s?.timing || {};
  const k = c.committee;
  // Named team signals, one per person
  const team = [...new Map((c.signals || []).filter((sg) => sg.type === 'team' && sg.value?.name).map((sg) => [sg.value.name, sg])).values()];
  const factorSum = s ? Object.keys(LABELS).reduce((a, key) => a + (s[key] || 0), 0) : 0;
  return (
    <>
      <p className="small back"><a href="/">Back to ranked startups</a></p>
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
        {s && <Reading total={s.total} verdict={k?.verdict} />}
      </div>

      <div className="grid2">
        <section className="panel" aria-labelledby="fit">
          <h2 id="fit">Thesis fit</h2>
          {s ? (
            <>
              <div className="assembly" role="img" aria-label={Object.entries(LABELS).map(([key, label]) => `${label} ${s[key]} of ${WEIGHTS[key]}`).join(', ')}>
                {Object.entries(LABELS).map(([key, label]) => (
                  <div className="seg" key={key} style={{ flexGrow: WEIGHTS[key] }}>
                    <div className="seg-bar"><i style={{ width: `${(100 * s[key]) / WEIGHTS[key]}%` }} /></div>
                    <div className="seg-label" aria-hidden="true"><b>{s[key]}</b> {label}</div>
                  </div>
                ))}
              </div>
              <div className="assembly-total">
                <span>Each length is sized to its weight. Together they make 100.</span>
                <span>{factorSum} earned{factorSum !== s.total ? `, ${s.total} after deductions` : ''}</span>
              </div>
              <ol className="factors">
                {Object.entries(LABELS).map(([key, label]) => (
                  <li key={key}>
                    <span className="f-name">{label}</span>
                    <span className="f-pts">{s[key]}<span> / {WEIGHTS[key]}</span></span>
                    <p>
                      {s.reasons?.[key]?.reason || 'No reason recorded.'}{' '}
                      {s.reasons?.[key]?.source_url && <a href={s.reasons[key].source_url} target="_blank" rel="noreferrer">Source</a>}
                    </p>
                  </li>
                ))}
              </ol>
              {s.reasons?.deductions?.length > 0 && (
                <p className="small muted deductions">Deductions: {s.reasons.deductions.map((d) => `${d.reason} (minus ${d.points})`).join('; ')}</p>
              )}
            </>
          ) : (
            <div className="empty">
              <p>This startup has signals but no score yet.</p>
              <p className="small muted">Run <code>npm run score</code> to score it against the thesis, then reload this page.</p>
            </div>
          )}
        </section>

        <div className="stack">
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

          <section className={`panel${k ? ` v-${k.verdict}` : ''}`} aria-labelledby="committee">
            <h3 id="committee">Investment committee</h3>
            {k ? (
              <>
                <div className={`verdict ${k.verdict}`}>{VERDICT[k.verdict]}</div>
                <ul className="plain">{(k.rationale || []).map((r, i) => <li key={i}>{r}</li>)}</ul>
                <h3 className="sub">Skeptic’s risks</h3>
                <ul className="plain">
                  {(k.risks || []).length ? k.risks.map((r, i) => (
                    <li key={i}>
                      <span className={`sev ${r.severity}`}>{r.severity}</span>{r.text}{' '}
                      {r.source_url && <a href={r.source_url} target="_blank" rel="noreferrer">Source</a>}
                    </li>
                  )) : <li className="muted">The Skeptic found no material risks in the sources it checked.</li>}
                </ul>
                <h3 className="sub">Ask the founder</h3>
                <ul className="plain">{(k.founder_questions || []).map((q, i) => <li key={i}>{q}</li>)}</ul>
                {k.intro_email && (
                  <>
                    <h3 className="sub">Draft intro email</h3>
                    <p className="email">{k.intro_email}</p>
                    <div className="actions"><CopyButton text={k.intro_email} /></div>
                  </>
                )}
              </>
            ) : (
              <RunCommittee id={c.id} />
            )}
          </section>

          {team.length > 0 && (
            <section className="panel" aria-labelledby="team">
              <h3 id="team">Team</h3>
              <ul className="plain">
                {team.map((sg) => (
                  <li key={sg.value.name}>
                    <strong>{sg.value.name}</strong>
                    {sg.value.background && <div className="small muted">{sg.value.background}</div>}
                    <div className="links">
                      <a href={linkedinUrl(sg.value.name, c.name)} target="_blank" rel="noreferrer">Find on LinkedIn</a>
                      {sg.source_url && <a href={sg.source_url} target="_blank" rel="noreferrer">Source</a>}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      <section className="section" aria-labelledby="signals">
        <h2 id="signals">Signals and sources</h2>
        {c.signals?.length ? (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Date</th><th>Type</th><th>Detail</th><th>Evidence</th><th>Source</th></tr></thead>
              <tbody>
                {c.signals.map((sg) => (
                  <tr key={sg.id}>
                    <td className="quiet" style={{ whiteSpace: 'nowrap' }}>{sg.signal_date || 'Undated'}</td>
                    <td className="quiet">{sg.type[0].toUpperCase() + sg.type.slice(1)}</td>
                    <td>{describe(sg)}</td>
                    <td>{sg.verified ? <span className="lamp verified">Verified</span> : <span className="lamp claimed">Claimed</span>}</td>
                    <td>{sg.source_url ? <a className="small" href={sg.source_url} target="_blank" rel="noreferrer">Open</a> : <span className="quiet">None</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">
            <p>No signals collected for this startup yet.</p>
            <p className="small muted">Run <code>npm run signals</code> and <code>npm run research</code> to gather grants, patents, hiring and news.</p>
          </div>
        )}
      </section>
    </>
  );
}
