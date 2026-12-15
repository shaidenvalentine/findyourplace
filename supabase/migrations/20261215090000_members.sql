-- Apply after 20261214180000_result_delivery. Only server code can access these records.
create table public.member_sessions (
  digest text primary key, email text not null, expires_at timestamptz not null
);
create index member_expiry on public.member_sessions(expires_at);
create table public.member_limits (bucket text primary key, until_at timestamptz not null, hits integer not null);
create table public.member_plans (
  email text primary key, plan jsonb not null, baseline jsonb not null, saved_at timestamptz not null default now()
);
create table public.member_billing (
  subscription_id text not null, sandbox boolean not null, email text not null,
  status text not null, renews_at timestamptz, ends_at timestamptz, changed_at timestamptz not null,
  primary key(subscription_id, sandbox)
);
create index member_billing_email on public.member_billing(email, sandbox);
create table public.member_checkouts (
  email text not null, sandbox boolean not null, until_at timestamptz not null,
  primary key(email,sandbox)
);
alter table public.member_sessions enable row level security;
alter table public.member_limits enable row level security;
alter table public.member_plans enable row level security;
alter table public.member_billing enable row level security;
alter table public.member_checkouts enable row level security;
revoke all on public.member_sessions, public.member_limits, public.member_plans, public.member_billing, public.member_checkouts from public,anon,authenticated;
grant select,insert,update,delete on public.member_sessions, public.member_limits, public.member_plans, public.member_billing, public.member_checkouts to service_role;

create function public.member_allow(k text, cap integer, seconds integer)
returns boolean language plpgsql set search_path = '' as $$
begin
  delete from public.member_limits where until_at <= now();
  delete from public.member_sessions where expires_at <= now();
  delete from public.result_codes where issued < now()-interval '10 minutes';
  insert into public.member_limits(bucket,until_at,hits) values(k,now()+make_interval(secs=>seconds),1)
  on conflict(bucket) do update set hits=public.member_limits.hits+1 where public.member_limits.hits<cap;
  return found;
end $$;
-- Sign-in also works for new members without a one-time purchase.
create function public.issue_member_code(address text, proof text)
returns boolean language plpgsql set search_path = '' as $$
begin
  insert into public.result_codes(email,digest) values(address,proof)
  on conflict(email) do update set digest=excluded.digest,issued=now(),attempts=0
    where public.result_codes.issued < now()-interval '1 minute';
  return found;
end $$;

create function public.member_reserve(address text, testing boolean)
returns boolean language plpgsql set search_path = '' as $$
begin
  if exists(select 1 from public.member_billing where email=address and sandbox=testing and status <> 'expired') then return false; end if;
  insert into public.member_checkouts(email,sandbox,until_at) values(address,testing,now()+interval '17 minutes')
  on conflict(email,sandbox) do update set until_at=excluded.until_at where public.member_checkouts.until_at<=now();
  return found;
end $$;

-- Ignore replays and older events, including an active event arriving after cancellation.
create function public.member_sync(sub_id text, testing boolean, address text, state text, renewal timestamptz, ending timestamptz, changed timestamptz)
returns boolean language plpgsql set search_path = '' as $$
begin
  insert into public.member_billing(subscription_id,sandbox,email,status,renews_at,ends_at,changed_at)
  values(sub_id,testing,address,state,renewal,ending,changed)
  on conflict(subscription_id,sandbox) do update set email=excluded.email,status=excluded.status,
    renews_at=excluded.renews_at,ends_at=excluded.ends_at,changed_at=excluded.changed_at
  where excluded.changed_at > public.member_billing.changed_at;
  return found;
end $$;
revoke all on function public.member_allow(text,integer,integer),public.issue_member_code(text,text),
 public.member_reserve(text,boolean),public.member_sync(text,boolean,text,text,timestamptz,timestamptz,timestamptz) from public,anon,authenticated;
grant execute on function public.member_allow(text,integer,integer),public.issue_member_code(text,text),
 public.member_reserve(text,boolean),public.member_sync(text,boolean,text,text,timestamptz,timestamptz,timestamptz) to service_role;
