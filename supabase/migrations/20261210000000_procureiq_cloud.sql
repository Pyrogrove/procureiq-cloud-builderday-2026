-- ProcureIQ cloud edition. All data is fictional.
create table public.approval_decisions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  scenario text not null check (scenario in ('initial','A','B')),
  scenario_label text not null,
  supplier text not null,
  decision text not null,
  decided_by text not null check (char_length(decided_by) between 1 and 100),
  role text not null check (char_length(role) between 1 and 100),
  notes text not null default '' check (char_length(notes) <= 1000),
  decided_at timestamptz not null default now()
);
alter table public.approval_decisions enable row level security;
-- Writes require a (anonymous) signed-in session and are scoped to the row owner.
create policy "own select" on public.approval_decisions for select to authenticated using (user_id = auth.uid());
create policy "own insert" on public.approval_decisions for insert to authenticated with check (user_id = auth.uid());
create policy "own delete" on public.approval_decisions for delete to authenticated using (user_id = auth.uid());
grant select, insert, delete on public.approval_decisions to authenticated;

create table public.suppliers_seed (
  code text primary key, name text not null, scenario text not null,
  net_comparable_cost_sgd numeric not null, recommended boolean not null default false
);
alter table public.suppliers_seed enable row level security;
create policy "read seed" on public.suppliers_seed for select to anon, authenticated using (true);
grant select on public.suppliers_seed to anon, authenticated;
