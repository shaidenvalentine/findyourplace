alter table public.unlocked_results add column first_displayed_at timestamptz;
-- Only server-verified provider orders populate this table. Never import email_captures.
create table public.result_delivery (
  run_id uuid primary key references public.unlocked_results(run_id) on delete cascade,
  provider_ref text unique not null,
  email text not null,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);
create index result_delivery_email on public.result_delivery(email);
create table public.result_codes (
  email text primary key,
  digest text not null,
  issued timestamptz not null default now(),
  attempts integer not null default 0
);
alter table public.result_delivery enable row level security;
alter table public.result_codes enable row level security;
revoke all on public.result_delivery, public.result_codes from public, anon, authenticated;
grant select, insert, update on public.result_delivery, public.result_codes to service_role;
grant delete on public.result_codes to service_role;

-- One current code per verified address. Throttle across all app instances.
create function public.issue_result_code(address text, proof text)
returns boolean language plpgsql set search_path = '' as $$
begin
  if not exists(select 1 from public.result_delivery where email=address) then return false; end if;
  insert into public.result_codes(email,digest) values(address,proof)
  on conflict(email) do update set digest=excluded.digest, issued=now(), attempts=0
    where public.result_codes.issued < now()-interval '1 minute';
  return found;
end $$;
create function public.consume_result_code(address text, proof text)
returns boolean language plpgsql set search_path = '' as $$
declare correct boolean;
begin
  update public.result_codes set attempts=attempts+1
    where email=address and issued>now()-interval '10 minutes' and attempts<5
    returning digest=proof into correct;
  if correct then
    delete from public.result_codes where email=address;
    return true;
  end if;
  return false;
end $$;
revoke all on function public.issue_result_code(text,text), public.consume_result_code(text,text) from public, anon, authenticated;
grant execute on function public.issue_result_code(text,text), public.consume_result_code(text,text) to service_role;
