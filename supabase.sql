-- edge by edge: event store for the live counters. Run once in the Supabase SQL editor.
-- The app's server uses the project's publishable key (SUPABASE_KEY, server-only env).
-- With these rules that key can only ADD known event types and read TOTALS; it cannot read, edit or delete rows.
create table if not exists public.events (
  id bigint generated always as identity primary key,
  type text not null,
  ref text,
  meta text,
  created_at timestamptz not null default now()
);
create index if not exists events_type_idx on public.events (type);
alter table public.events enable row level security;

create policy "insert known events" on public.events
  for insert to anon
  with check (
    type in ('result','share_whatsapp','share_linkedin','share_copy','share_native','share_download','waitlist_click','fight_back','referral_open')
    and coalesce(length(ref), 0) <= 40
    and coalesce(length(meta), 0) <= 120
  );
grant insert on public.events to anon;

create or replace function public.event_counts()
returns table(type text, n bigint)
language sql security definer set search_path = '' stable
as $$ select e.type, count(*) from public.events e group by e.type $$;
revoke all on function public.event_counts() from public;
revoke execute on function public.event_counts() from authenticated;
grant execute on function public.event_counts() to anon;
