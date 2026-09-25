'use client';
import { useState } from 'react';

export default function RunCommittee({ id }) {
  const [state, setState] = useState('idle');
  const [error, setError] = useState('');
  async function run() {
    setState('running');
    try {
      const res = await fetch('/api/committee', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) });
      if (!res.ok) throw new Error((await res.json()).error || `Request failed (${res.status})`);
      window.location.reload();
    } catch (e) {
      setError(e.message);
      setState('idle');
    }
  }
  return (
    <>
      <p className="muted">The Skeptic and Partner agents have not reviewed this startup yet.</p>
      <button onClick={run} disabled={state === 'running'}>
        {state === 'running' ? 'Committee is reviewing, about a minute' : 'Run committee review'}
      </button>
      {error && <p className="small" style={{ color: 'var(--stop)' }}>Review failed: {error}</p>}
    </>
  );
}
