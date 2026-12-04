-- Sente (trysente.com) Supabase Schema
-- Run this in your Supabase SQL Editor to enable persistence for startups, jobs, and 30-min alerts.

create extension if not exists "pgcrypto";

create table if not exists public.startups (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  domain text not null,
  ats_type text not null check (ats_type in ('ashby', 'greenhouse', 'lever')),
  ats_slug text not null,
  stage text not null check (stage in ('Seed', 'Series A', 'Series B', 'Series C+')),
  sector text not null,
  funding_amount text not null,
  funding_date text not null,
  lead_investors text not null,
  funding_summary text not null,
  hq text not null,
  h1b_verified boolean not null default false,
  h1b_approvals_recent integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.jobs (
  id text primary key,
  startup_slug text not null references public.startups(slug) on delete cascade,
  title text not null,
  department text not null,
  location text not null,
  work_mode text not null check (work_mode in ('Remote', 'Hybrid', 'Onsite')),
  apply_url text not null,
  posted_at timestamptz not null,
  first_seen_at timestamptz not null default now(),
  is_active boolean not null default true
);

create index if not exists idx_jobs_first_seen on public.jobs (first_seen_at desc);
create index if not exists idx_jobs_startup_slug on public.jobs (startup_slug);

create table if not exists public.alert_watchers (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  channel text not null default 'email' check (channel in ('email', 'slack', 'whatsapp')),
  webhook_or_handle text,
  stages text[] not null default '{}',
  sectors text[] not null default '{}',
  work_modes text[] not null default '{}',
  role_keywords text not null default '',
  h1b_only boolean not null default false,
  cadence_minutes integer not null default 30,
  is_active boolean not null default true,
  last_notified_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_alert_watchers_active on public.alert_watchers (is_active) where is_active = true;

-- Enable Row Level Security
alter table public.startups enable row level security;
alter table public.jobs enable row level security;
alter table public.alert_watchers enable row level security;

-- Public read for startups & jobs (radar feed)
create policy "Public read startups" on public.startups for select using (true);
create policy "Public read jobs" on public.jobs for select using (true);
