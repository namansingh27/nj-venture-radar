'use client';
import { useEffect, useRef, useState } from 'react';

const EXAMPLES = [
  'Climate and battery hardware startups with federal grants and no Series A yet',
  'AI startups selling to hospitals or pharma, based near Princeton or New Brunswick',
  'Advanced manufacturing or materials companies with patents that are starting to hire sales',
];
const WHO = { scout: 'Scout', skeptic: 'Skeptic', partner: 'Partner', system: 'System' };
const ROSTER = [
  ['scout', 'Searches NJ grant awards, patents and the web, then verifies each company is based here and operating.'],
  ['skeptic', 'Looks for reasons not to invest and cites a source for every risk it flags.'],
  ['partner', 'Weighs the case against the thesis and makes the call: reach out, watch or pass.'],
];
const VERDICT = { reach_out: 'Reach out now', watch: 'Watch', pass: 'Pass' };
const SAVED = 'scout:lastRun';

export default function ScoutPage() {
  const [mandate, setMandate] = useState(EXAMPLES[0]);
  const [events, setEvents] = useState([]);
  const [running, setRunning] = useState(false);
  const [hasSaved, setHasSaved] = useState(false);
  const feedEnd = useRef(null);

  useEffect(() => {
    try { setHasSaved(Boolean(localStorage.getItem(SAVED))); } catch {}
  }, []);
  useEffect(() => { feedEnd.current?.scrollIntoView({ block: 'nearest' }); }, [events.length]);

  async function run() {
    setRunning(true);
    setEvents([]);
    const all = [];
    try {
      const res = await fetch('/api/scout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mandate }) });
      if (!res.ok || !res.body) {
        const msg = (await res.json().catch(() => ({}))).error || `Request failed (${res.status})`;
        throw new Error(msg);
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop();
        for (const line of lines) {
          if (!line.trim()) continue;
          const e = JSON.parse(line);
          all.push(e);
          setEvents((x) => [...x, e]);
        }
      }
      if (all.some((e) => e.kind === 'candidate')) {
        try { localStorage.setItem(SAVED, JSON.stringify({ mandate, events: all })); setHasSaved(true); } catch {}
      }
    } catch (e) {
      setEvents((x) => [...x, { agent: 'system', kind: 'error', text: e.message }]);
    }
    setRunning(false);
  }

  // Backup for the demo: replay the last successful run at a readable pace
  async function replay() {
    let saved;
    try { saved = JSON.parse(localStorage.getItem(SAVED)); } catch {}
    if (!saved) return;
    setRunning(true);
    setMandate(saved.mandate);
    setEvents([]);
    for (const e of saved.events) {
      await new Promise((r) => setTimeout(r, e.kind === 'candidate' || e.kind === 'result' ? 900 : 350));
      setEvents((x) => [...x, e]);
    }
    setRunning(false);
  }

  const candidates = events.filter((e) => e.kind === 'candidate').map((e) => e.data);
  const scores = Object.fromEntries(events.filter((e) => e.data?.total != null).map((e) => [e.data.id, e.data.total]));
  const verdicts = Object.fromEntries(events.filter((e) => e.kind === 'result').map((e) => [e.data.id, e.data.verdict]));
  const active = [...events].reverse().find((e) => e.agent !== 'system')?.agent || 'scout';
  const finished = !running && events.length > 0;
  const wire = events.filter((e) => e.text);

  return (
    <>
      <h1>Tell the Scout what you’re looking for</h1>
      <p className="lede">
        Three agents work in sequence on your mandate. Each one reports on the wire below as it goes.
      </p>
      <div className="roster">
        {ROSTER.map(([a, text]) => (
          <div key={a} className={`a-${a}`}><b>{WHO[a]}</b>{text}</div>
        ))}
      </div>

      <section className="section panel scout-box" aria-label="Mandate">
        <label htmlFor="mandate" className="small muted">Mandate</label>
        <textarea id="mandate" value={mandate} onChange={(e) => setMandate(e.target.value)} disabled={running} />
        <div className="examples">
          {EXAMPLES.map((ex) => (
            <button key={ex} type="button" onClick={() => setMandate(ex)} disabled={running}>{ex}</button>
          ))}
        </div>
        <div className="run-row">
          <button onClick={run} disabled={running || mandate.trim().length < 8}>{running ? 'Agents working' : 'Run Scout'}</button>
          {hasSaved && <button className="ghost" onClick={replay} disabled={running}>Replay last run</button>}
          <span className="muted small">
            {mandate.trim().length < 8 ? 'Describe a sector, stage or place in a few words to start.' : 'A live run takes one to two minutes.'}
          </span>
        </div>
      </section>

      {(events.length > 0 || running) && (
        <div className="grid2">
          <section className="panel" aria-labelledby="feed-title">
            <h2 id="feed-title">On the wire</h2>
            <ul className="wire" aria-live="polite">
              {wire.map((e, i) => (
                <li key={i} className={`a-${e.agent} k-${e.kind}${i === wire.length - 1 ? ' new' : ''}`}>
                  <span className="who">{WHO[e.agent] || e.agent}</span>
                  <span className="what">{e.text}</span>
                </li>
              ))}
              {running && (
                <li className={`a-${active} waiting`}>
                  <span className="who">{WHO[active]}</span>
                  <span className="what">{wire.length ? 'Working on the next step.' : 'Reading the mandate.'}</span>
                </li>
              )}
            </ul>
            <div ref={feedEnd} />
          </section>

          <section className="panel" aria-labelledby="found-title">
            <h2 id="found-title">New companies</h2>
            {candidates.length ? (
              <ul className="plain found">
                {candidates.map((c) => (
                  <li key={c.id}>
                    <a href={`/startup/${c.id}`}>{c.name}</a>
                    <span className="reading-mini">
                      {scores[c.id] != null && <span className="pts">{scores[c.id]}</span>}
                      {verdicts[c.id]
                        ? <span className={`lamp ${verdicts[c.id]}`}>{VERDICT[verdicts[c.id]]}</span>
                        : <span className="lamp none">{running ? 'In committee' : 'No verdict'}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            ) : finished ? (
              <div className="empty">
                <p>The Scout found no new New Jersey companies for this mandate.</p>
                <p className="small muted">Broaden the sector, drop the stage requirement, or name a nearby region, then run again.</p>
              </div>
            ) : (
              <div className="empty">
                <p>Nothing verified yet.</p>
                <p className="small muted">A company appears here only after the Scout confirms it is based in New Jersey and still operating, usually a minute in.</p>
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}
