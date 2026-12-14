-- create notes
-- Each signed-in user can create, read, update and delete only their own notes.
-- Table, grants and RLS policies live in the same migration (AWS best practice).

create table public.notes (
  id         bigint generated always as identity primary key,
  owner_id   text not null default auth.uid()           -- text, to match auth.uid()
             references auth."user"(id) on delete cascade,
  title      text not null check (char_length(title) between 1 and 120),
  body       text not null default '' check (char_length(body) <= 5000),
  created_at timestamptz not null default now()
);

create index notes_owner_idx on public.notes (owner_id);

alter table public.notes enable row level security;

-- One policy per operation, each with an owner check.
-- (select auth.uid()) is evaluated once per statement, not once per row.
create policy "notes_select_own" on public.notes for select
  to authenticated using ((select auth.uid()) = owner_id);
create policy "notes_insert_own" on public.notes for insert
  to authenticated with check ((select auth.uid()) = owner_id);
create policy "notes_update_own" on public.notes for update
  to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "notes_delete_own" on public.notes for delete
  to authenticated using ((select auth.uid()) = owner_id);

-- Clients only ever write title and body; id, owner_id and created_at are set by the database.
grant select, delete on public.notes to authenticated;
grant insert (title, body), update (title, body) on public.notes to authenticated;
