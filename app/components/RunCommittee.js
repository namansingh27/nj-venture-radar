'use client';
import { useState } from 'react';

export default function RunCommittee({ id }) {
  const [state, setState] = useState('idle');
  const [error, setError] = useState('');
  async function run() {
    setState('running');
    setError('');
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
      <p className="muted">
        {state === 'running'
          ? 'The Skeptic is checking sources for reasons not to invest, then the Partner decides. This takes about a minute; the page reloads with the verdict.'
          : 'No verdict yet. The Skeptic looks for reasons not to invest, then the Partner makes the call and drafts an intro email.'}
      </p>
      <button onClick={run} disabled={state === 'running'}>
        {state === 'running' ? 'Committee reviewing' : 'Run committee review'}
      </button>
      {error && <p className="small error" role="alert">Review failed: {error}. Check ANTHROPIC_API_KEY and try again.</p>}
    </>
  );
}
