create table public.cards (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name text not null, element text not null, rarity text not null,
  attack int not null, defense int not null, hp int not null,
  ability_name text not null, ability_type text not null, ability_desc text not null,
  flavor text, image_url text, created_at timestamptz default now()
);
alter table public.cards enable row level security;
create policy "cards readable" on public.cards for select to authenticated using (true);
create policy "cards insert own" on public.cards for insert to authenticated with check (owner = auth.uid());
create policy "cards delete own" on public.cards for delete to authenticated using (owner = auth.uid());

create table public.battles (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  host uuid not null references auth.users(id) default auth.uid(),
  guest uuid references auth.users(id),
  host_name text, guest_name text,
  status text not null default 'waiting', -- waiting | prep | done
  prep_ends_at timestamptz,
  host_cards jsonb, guest_cards jsonb,
  result jsonb,
  created_at timestamptz default now()
);
alter table public.battles enable row level security;
create policy "battles readable" on public.battles for select to authenticated using (true);
create policy "battles insert host" on public.battles for insert to authenticated with check (host = auth.uid());
create policy "battles update players" on public.battles for update to authenticated
  using (host = auth.uid() or guest = auth.uid() or (guest is null and status = 'waiting'))
  with check (host = auth.uid() or guest = auth.uid());
alter publication supabase_realtime add table public.battles;
alter table public.battles replica identity full;

insert into storage.buckets (id, name, public) values ('card-images', 'card-images', true) on conflict do nothing;
create policy "card images read" on storage.objects for select using (bucket_id = 'card-images');
create policy "card images upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'card-images' and (storage.foldername(name))[1] = auth.uid()::text);
