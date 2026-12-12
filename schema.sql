-- Apply in a dedicated Supabase project before deploying.
create table if not exists public.bb_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  stripe_customer_id text not null unique
);
create table if not exists public.bb_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  used integer not null check (used >= 0),
  primary key(user_id, day)
);
create table if not exists public.bb_history (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  tool text not null,
  result text not null,
  created_at timestamptz not null default now()
);
create index if not exists bb_history_user_recent on public.bb_history(user_id, created_at desc);
alter table public.bb_profiles enable row level security;
alter table public.bb_usage enable row level security;
alter table public.bb_history enable row level security;
revoke all on public.bb_profiles, public.bb_usage, public.bb_history from anon, authenticated;
grant select, insert, update on public.bb_profiles, public.bb_usage, public.bb_history to service_role;
grant usage, select on sequence public.bb_history_id_seq to service_role;
create or replace function public.bb_reserve_generation(p_user_id uuid, p_limit integer)
returns integer language plpgsql security invoker set search_path = '' as $$
declare n integer;
begin
  if p_limit not in (5,100) then raise exception 'bad limit'; end if;
  insert into public.bb_usage(user_id,day,used)
  values(p_user_id,(now() at time zone 'UTC')::date,1)
  on conflict(user_id,day) do update set used=public.bb_usage.used+1
  where public.bb_usage.used<p_limit
  returning used into n;
  if n is null then return -1; end if;
  return p_limit-n;
end;
$$;
revoke execute on function public.bb_reserve_generation(uuid,integer) from public, anon, authenticated;
grant execute on function public.bb_reserve_generation(uuid,integer) to service_role;

-- Isolate sandbox Stripe customers from real subscriptions.
create table if not exists public.bb_test_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  stripe_customer_id text not null unique
);
alter table public.bb_test_profiles enable row level security;
revoke all on public.bb_test_profiles from anon, authenticated;
grant select, insert, update on public.bb_test_profiles to service_role;

-- Authenticated support requests. No public contact details or anonymous access.
create table if not exists public.bb_support (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  message text not null check (char_length(message) between 10 and 2000),
  created_at timestamptz not null default now()
);
alter table public.bb_support enable row level security;
revoke all on public.bb_support from public, anon, authenticated;
grant select, insert on public.bb_support to service_role;
grant usage, select on sequence public.bb_support_id_seq to service_role;
create index if not exists bb_support_user_time on public.bb_support(user_id,created_at desc);
create or replace function public.bb_submit_support(p_user_id uuid, p_message text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  if char_length(p_message) not between 10 and 2000 then raise exception 'invalid message'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 0));
  if (select count(*) from public.bb_support where user_id=p_user_id and created_at >= now() - interval '24 hours') >= 3 then return false; end if;
  insert into public.bb_support(user_id,message) values(p_user_id,p_message);
  return true;
end;
$$;
revoke execute on function public.bb_submit_support(uuid,text) from public, anon, authenticated;
grant execute on function public.bb_submit_support(uuid,text) to service_role;
