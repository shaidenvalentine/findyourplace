-- Private bookmarks only. Entitlement always comes from the current billing record.
create table public.member_reports (
  run_id uuid not null references public.onboarding_runs(id) on delete cascade,
  sandbox boolean not null,
  email text not null,
  created_at timestamptz not null default now(),
  primary key (run_id, sandbox)
);
create index member_reports_account on public.member_reports(email, sandbox, created_at desc);
alter table public.member_reports enable row level security;
revoke all on public.member_reports from public, anon, authenticated, service_role;
grant select, insert on public.member_reports to service_role;
