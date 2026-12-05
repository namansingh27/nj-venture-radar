import { loadBoard } from '@/lib/supabase';
import { WINDOWS } from '@/lib/scoring';
import RankedList from './components/RankedList';

export const dynamic = 'force-dynamic';

export default async function Home({ searchParams }) {
  const { county } = await searchParams;
  let rows = [];
  let error = null;
  try {
    rows = await loadBoard();
  } catch (e) {
    error = e.message;
  }

  if (error) {
    return (
      <div className="empty-state">
        <h1>The board could not load</h1>
        <p className="lede">Supabase returned: {error}</p>
        <ol>
          <li>Check that <code>SUPABASE_URL</code> and <code>SUPABASE_SERVICE_ROLE_KEY</code> are set in .env.local.</li>
          <li>Restart <code>npm run dev</code> so the new values are picked up.</li>
        </ol>
      </div>
    );
  }

  if (!rows.length) {
    return (
      <div className="empty-state">
        <h1>No startups on the board yet</h1>
        <p className="lede">The database is connected but nothing has been scored. Run the pipeline once to fill it.</p>
        <ol>
          <li><code>npm run pipeline</code> seeds New Jersey SBIR awards, gathers signals, researches, scores and runs the committee. Expect several minutes.</li>
          <li>Or run the steps one at a time: <code>npm run seed</code>, <code>signals</code>, <code>research</code>, <code>score</code>, <code>committee</code>.</li>
          <li>To add companies by mandate instead, use the <a href="/scout">Scout</a>.</li>
        </ol>
      </div>
    );
  }

  const undiscovered = rows.filter((r) => r.score.undiscovered).length;
  const soon = rows.filter((r) => r.score.raise_window === WINDOWS.soon);
  const reachOut = rows.filter((r) => r.committee?.verdict === 'reach_out').length;
  const nextUp = rows.filter((r) => r.score.raise_window === WINDOWS.mid).length;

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
              <span className="score">{r.score.total}</span>
              <span className="name">{r.name}</span>
              <span className="where">
                {r.county && r.county !== 'Unknown' ? `${r.county} County` : r.city || 'New Jersey'}
                <br />
                {r.sector}
              </span>
              <span className="why">{r.score.why_now}</span>
            </a>
          ))
        ) : (
          <p className="board-empty">
            <strong>Nobody is likely to raise in the next six months.</strong>{' '}
            {nextUp ? `${nextUp} startup${nextUp === 1 ? ' is' : 's are'} in the 6 to 12 month window; filter the list below by Likely raising to see them.` : 'Re-run npm run signals to refresh grant end dates and hiring.'}
          </p>
        )}
      </section>

      <section className="section" aria-labelledby="list-title">
        <h2 id="list-title">All startups by thesis fit</h2>
        <RankedList rows={rows} initialCounty={rows.some((r) => r.county === county) ? county : ''} />
      </section>
    </>
  );
}
