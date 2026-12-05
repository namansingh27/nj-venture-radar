export default function Loading() {
  return (
    <div className="empty" role="status">
      <p>Loading the latest scores and signals from the database.</p>
      <p className="small muted">This usually takes a second or two. If it hangs, check that Supabase is reachable.</p>
    </div>
  );
}
