'use client';
import { useEffect, useRef, useState } from 'react';

const EXAMPLES = [
  'Climate and battery hardware startups with federal grants and no Series A yet',
  'AI startups selling to hospitals or pharma, based near Princeton or New Brunswick',
  'Advanced manufacturing or materials companies with patents that are starting to hire sales',
];
const WHO = { scout: 'Scout', skeptic: 'Skeptic', partner: 'Partner', system: 'System' };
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

  return (
    <>
      <h1>Tell the Scout what you’re looking for</h1>
      <p className="lede">
        The Scout searches New Jersey federal grant awards, patents and the web for companies you don’t track yet.
        The Skeptic then looks for reasons not to invest, and the Partner makes the call.
      </p>

      <section className="section panel scout-box" aria-label="Mandate">
        <label htmlFor="mandate" className="small muted">Mandate</label>
        <textarea id="mandate" value={mandate} onChange={(e) => setMandate(e.target.value)} disabled={running} />
        <div className="examples">
          {EXAMPLES.map((ex) => (
            <button key={ex} type="button" onClick={() => setMandate(ex)} disabled={running}>{ex}</button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <button onClick={run} disabled={running || mandate.trim().length < 8}>{running ? 'Agents working' : 'Run Scout'}</button>
          {hasSaved && <button className="ghost" onClick={replay} disabled={running}>Replay last run</button>}
          <span className="muted small">A live run takes one to two minutes.</span>
        </div>
      </section>

      {(events.length > 0 || running) && (
        <div className="grid2">
          <section className="panel" aria-labelledby="feed-title" aria-live="polite">
            <h2 id="feed-title">What the agents are doing</h2>
            <ul className="feed">
              {events.map((e, i) => (
                <li key={i} className={i === events.length - 1 ? 'new' : ''}>
                  <span className={`who ${e.agent}`}>{WHO[e.agent] || e.agent}</span>
                  <span style={e.kind === 'error' ? { color: 'var(--stop)' } : undefined}>{e.text}</span>
                </li>
              ))}
              {running && <li><span className="who system">System</span><span className="muted">Working…</span></li>}
            </ul>
            <div ref={feedEnd} />
          </section>

          <section className="panel" aria-labelledby="found-title">
            <h2 id="found-title">New companies</h2>
            {candidates.length ? (
              <ul className="plain">
                {candidates.map((c) => (
                  <li key={c.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center' }}>
                    <a href={`/startup/${c.id}`} style={{ fontWeight: 600 }}>{c.name}</a>
                    <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      {scores[c.id] != null && <strong>{scores[c.id]}/100</strong>}
                      {verdicts[c.id] ? <span className={`tag ${verdicts[c.id]}`}>{VERDICT[verdicts[c.id]]}</span> : <span className="muted small">Committee reviewing</span>}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">Companies appear here as the Scout verifies them.</p>
            )}
          </section>
        </div>
      )}
    </>
  );
}
