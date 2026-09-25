# NJ Venture Radar

AI venture analyst for 1435 Capital. Finds New Jersey startups from public signals, scores them against 1435's thesis,
predicts raise timing (Grant Cliff), and runs an AI Investment Committee (Scout, Skeptic, Partner agents).

## Setup (10 minutes)

1. **Install:** `npm install` (Node 20.6 or newer, needed for `--env-file`)
2. **Env:** `cp .env.example .env.local` and fill in:
   - `ANTHROPIC_API_KEY`, and make sure **web search is enabled** for your org in the Anthropic Console
   - `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (Supabase project settings, API)
   - `PATENTSVIEW_API_KEY` (free, request at patentsview.org; leave blank to skip patents)
3. **Database:** resume your Supabase project if paused, then paste `supabase/schema.sql` into the SQL editor and run it.

## Pipeline (run in order, results are cached in Supabase)

| Step | Command | What it does | Time |
| --- | --- | --- | --- |
| 1 | `npm run seed` | Pulls NJ SBIR/STTR awards, saves `data/nj_awards.json`, seeds top 40 startups | 5 to 10 min |
| 2 | `npm run signals` | Patents, ATS hiring (Greenhouse, Ashby, Lever), Haiku classification | 5 min |
| 3 | `npm run research` | Research agent (Sonnet + web search): funding, team, customers, news | 10 to 15 min |
| 4 | `npm run score` | Thesis scoring + Grant Cliff + Undiscovered flag | 5 min |
| 5 | `npm run committee` | Skeptic + Partner agents on the top 10 | 5 min |

Useful flags: `npm run seed -- --limit 30`, `npm run research -- --limit 10`, `npm run committee -- --top 5`.
Every step is safe to rerun.

**If the SBIR API is down** (it often is): go to sbir.gov awards search, filter State = New Jersey, export results
as CSV, save it as `data/sbir_nj.csv`, then run `npm run seed -- --csv data/sbir_nj.csv`.

## App

`npm run dev`, then open http://localhost:3000

- `/` Ranked startups: Raising soon board, filters, Undiscovered toggle
- `/startup/[id]` Startup card: factor reasons with sources, Grant Cliff, Committee verdict, signals table
- `/scout` Live Scout: type a mandate, watch the agents work, new companies get scored and judged
- `/ecosystem` NJ county map, sector clusters, signal mix per sector

**Run the demo locally**, not on Vercel. Live Scout runs take 1 to 2 minutes, which can exceed hosted function limits.

## Before the demo

- [ ] Spot check 10 facts on startup cards against their source links
- [ ] Run Scout once with your demo mandate so "Replay last run" is available as a backup
- [ ] Pick the startup you will open live (Raising soon, Reach out now, good sources)
- [ ] Check the Scout's new companies really are NJ based

## Architecture

- `lib/claude.js` Claude client, agent loop (custom tools + Anthropic web search server tool, pause_turn handling)
- `lib/agents.js` Classifier, research agent, scorer, Skeptic, Partner, Scout orchestration
- `lib/prompts.js` Thesis, rubric, sector list, all system prompts
- `lib/scoring.js` Grant Cliff rules, deductions, totals (rules, not the model, decide the numbers)
- `lib/sources.js` SBIR API and CSV, award pool search, PatentsView, ATS job boards
- `pipeline/` Batch steps 1 to 5
- `app/` Next.js pages and API routes (`/api/scout` streams NDJSON events)

Models: `claude-sonnet-5` for agents and scoring, `claude-haiku-4-5-20251001` for classification.
Override with `CLAUDE_SMART_MODEL` / `CLAUDE_FAST_MODEL`.

## Troubleshooting

- **Web search errors:** web search must be enabled for the org in the Anthropic Console.
- **429 rate limits:** batches are 3 with a 3 second delay; lower with `--limit` or raise the delay in `lib/util.js`.
- **PatentsView 400/403:** check the key; field names for the PatentSearch API may need adjusting in `checkPatents`.
- **Few hiring signals:** most small NJ startups are not on Greenhouse/Ashby/Lever; the research agent falls back to careers pages (marked Claimed).
- **Empty home page:** the pipeline has not reached step 4, or the Supabase env vars are wrong.
