import { loadBoard } from '@/lib/supabase';
import { WINDOWS } from '@/lib/scoring';
import RankedList from './components/RankedList';

export const dynamic = 'force-dynamic';

export default async function Home() {
  let rows = [];
  let error = null;
  try {
    rows = await loadBoard();
  } catch (e) {
    error = e.message;
  }

  if (error || !rows.length) {
    return (
      <>
        <h1>No startups scored yet</h1>
        <p className="lede">
          {error ? `Could not load data: ${error}. Check SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local.` : 'Run the pipeline to seed and score New Jersey startups: npm run pipeline.'}
        </p>
      </>
    );
  }

  const undiscovered = rows.filter((r) => r.score.undiscovered).length;
  const soon = rows.filter((r) => r.score.raise_window === WINDOWS.soon);
  const reachOut = rows.filter((r) => r.committee?.verdict === 'reach_out').length;

  return (
    <>
      <h1>New Jersey startups to call before their next round</h1>
      <p className="lede">
        <strong>{rows.length}</strong> startups scored against 1435’s thesis. <strong>{undiscovered}</strong> have
        federal grants or patents and no VC backing yet. <strong>{soon.length}</strong> are likely to raise within six
        months. The committee says reach out to <strong>{reachOut}</strong>.
      </p>

      <section className="board" aria-labelledby="board-title">
        <div className="board-head">
          <h2 id="board-title">Raising soon</h2>
          <p>Federal grant ending, hiring picking up, or a long gap since the last round. Sorted by thesis fit.</p>
        </div>
        {soon.length ? (
          soon.slice(0, 6).map((r) => (
            <a key={r.id} href={`/startup/${r.id}`} className="board-row">
              <span className="name">{r.name}</span>
              <span className="where">
                {r.county && r.county !== 'Unknown' ? `${r.county} County` : r.city || 'New Jersey'}
                <br />
                {r.sector}
              </span>
              <span className="num">{r.score.total}</span>
              <span className="why">{r.score.why_now}</span>
            </a>
          ))
        ) : (
          <p className="board-empty">No startups in the 0 to 6 month window yet.</p>
        )}
      </section>

      <section className="section" aria-labelledby="list-title">
        <h2 id="list-title">All startups by thesis fit</h2>
        <RankedList rows={rows} />
      </section>
    </>
  );
}
