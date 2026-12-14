// Offline check of migrations + RLS on PGlite (in-process Postgres). It is NOT the Amplify backend:
// auth.uid(), auth."user" and the anon/authenticated roles are stubbed below. Always re-test
// through the Data API on the local backend or a preview branch (see README).
// Test the app's migrations and RLS rules on an in-process Postgres (PGlite).
// auth.uid() and the auth."user" table are stand-ins for what the Amplify backend provides.
import { PGlite } from '@electric-sql/pglite'
import { readFileSync, readdirSync } from 'node:fs'

const dir = process.argv[2] ?? 'migrations'
const db = new PGlite()
const results = []
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`) }

await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth;
  create table auth."user" (id text primary key, email text);
  create function auth.uid() returns text language sql stable as $$ select nullif(current_setting('test.uid', true), '') $$;
  grant usage on schema auth to anon, authenticated;
  grant usage on schema public to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  insert into auth."user" values ('user-a','a@example.com'), ('user-b','b@example.com');
`)
for (const f of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
  await db.exec(`begin; ${readFileSync(`${dir}/${f}`, 'utf8')}; commit;`)
  console.log(`applied ${f}`)
}

async function as(role, uid, sql, params) {
  await db.exec(`reset role; select set_config('test.uid', '${uid ?? ''}', false); set role ${role};`)
  try { return { rows: (await db.query(sql, params)).rows } }
  catch (e) { return { error: e.message } }
  finally { await db.exec('reset role') }
}

let r = await as('authenticated', 'user-a', `insert into public.notes (title, body) values ('A private','secret') returning id, owner_id, is_public`)
check('A inserts a note; owner_id defaults to A, private by default', r.rows?.[0]?.owner_id === 'user-a' && r.rows[0].is_public === false, JSON.stringify(r))
const privId = r.rows?.[0]?.id
r = await as('authenticated', 'user-a', `insert into public.notes (title, is_public) values ('A public', true) returning id`)
const pubId = r.rows?.[0]?.id
check('A inserts a public note', !!pubId, JSON.stringify(r))

r = await as('authenticated', 'user-b', `select id from public.notes where id = $1`, [privId])
check("B can't read A's private note", r.rows?.length === 0, JSON.stringify(r))
r = await as('authenticated', 'user-b', `select id from public.notes where id = $1`, [pubId])
check("B can read A's public note", r.rows?.length === 1, JSON.stringify(r))
r = await as('anon', null, `select id, title from public.notes`)
check('Signed-out visitor sees only public notes', r.rows?.length === 1 && r.rows[0].id === pubId, JSON.stringify(r))

r = await as('anon', null, `select owner_id from public.notes`)
check("Signed-out visitor can't read owner_id", !!r.error, r.error)
r = await as('authenticated', 'user-b', `update public.notes set title = 'hacked' where id = $1 returning id`, [pubId])
check("B can't update A's public note", r.rows?.length === 0, JSON.stringify(r))
r = await as('authenticated', 'user-b', `delete from public.notes where id = $1 returning id`, [pubId])
check("B can't delete A's public note", r.rows?.length === 0, JSON.stringify(r))
r = await as('authenticated', 'user-b', `insert into public.notes (title) values ('spoof') returning id`)
check('B can insert their own note', r.rows?.length === 1, JSON.stringify(r))
r = await as('authenticated', 'user-b', `insert into public.notes (title, owner_id) values ('spoof', 'user-a')`)
check("B can't create a note owned by A", !!r.error, r.error)
r = await as('authenticated', 'user-a', `update public.notes set owner_id = 'user-b' where id = $1`, [privId])
check("A can't hand a note to B (owner_id not writable)", !!r.error, r.error)
r = await as('anon', null, `insert into public.notes (title) values ('anon')`)
check("Signed-out visitor can't insert", !!r.error, r.error)
r = await as('authenticated', 'user-a', `update public.notes set is_public = true where id = $1 returning is_public`, [privId])
check('A can make own note public', r.rows?.[0]?.is_public === true, JSON.stringify(r))
r = await as('authenticated', 'user-a', `insert into public.notes (title) values ('')`)
check('Empty title is rejected by check constraint', !!r.error, r.error)
r = await as('authenticated', 'user-a', `delete from public.notes where id = $1 returning id`, [privId])
check('A can delete own note', r.rows?.length === 1, JSON.stringify(r))

const failed = results.filter((x) => !x.ok).length
console.log(`\n${results.length - failed}/${results.length} checks passed`)
process.exit(failed ? 1 : 0)
