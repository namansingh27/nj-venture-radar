-- NJ Venture Radar schema. Run in the Supabase SQL editor.
create extension if not exists pgcrypto;

create table if not exists startups (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  website text,
  city text,
  county text,
  sector text,
  stage text default 'Unknown',
  last_round_date date,
  has_institutional_vc boolean default false,
  website_live boolean,
  commercial_hire boolean default false,
  description text,
  tech_summary text,
  discovered_by text default 'seed',          -- seed | scout
  created_at timestamptz default now()
);

create table if not exists signals (
  id uuid primary key default gen_random_uuid(),
  startup_id uuid not null references startups(id) on delete cascade,
  type text not null,                          -- grant, patent, hiring, accelerator, funding, customer, team, news
  value jsonb not null default '{}',
  signal_date date,
  source_url text not null,
  verified boolean default true,               -- third party (true) vs company claim (false)
  retrieved_at timestamptz default now()
);
create index if not exists signals_startup_idx on signals(startup_id);

create table if not exists scores (
  startup_id uuid primary key references startups(id) on delete cascade,
  moat int, revenue_path int, momentum int, team int, stage_fit int,
  deductions int default 0,
  total int,
  reasons jsonb,                               -- { moat: {reason, source_url}, ... }
  raise_window text,                           -- '0 to 6 months' | '6 to 12 months' | '12+ months'
  why_now text,
  grant_end_date date,
  grant_end_estimated boolean default false,
  timing jsonb,                                -- raw Grant Cliff facts
  undiscovered boolean default false,
  updated_at timestamptz default now()
);

create table if not exists committee (
  startup_id uuid primary key references startups(id) on delete cascade,
  verdict text,                                -- reach_out | watch | pass
  rationale jsonb,
  risks jsonb,
  founder_questions jsonb,
  intro_email text,
  created_at timestamptz default now()
);
