-- public notes
-- Schema change shipped as a NEW migration (never edit an applied one).
-- Owners can mark a note public; anyone, even signed out, can read public notes.
-- Only owners can still write.

alter table public.notes add column is_public boolean not null default false;  -- constant default: safe on tables with rows

create index notes_public_idx on public.notes (created_at desc) where is_public;

drop policy "notes_select_own" on public.notes;
create policy "notes_select_public_or_own" on public.notes for select
  to anon, authenticated
  using (is_public or (select auth.uid()) = owner_id);

-- Signed-out visitors get only the columns a public feed needs, not owner_id.
grant select (id, title, body, is_public, created_at) on public.notes to anon;
grant insert (is_public), update (is_public) on public.notes to authenticated;
