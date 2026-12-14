'use client'

import { useCallback, useEffect, useState } from 'react'
import { backend, type Note } from '@/lib/backend'

type PublicNote = Pick<Note, 'id' | 'title' | 'body' | 'created_at'>

export default function Home() {
  const [ready, setReady] = useState(false)
  const [email, setEmail] = useState<string | null>(null)
  const [myNotes, setMyNotes] = useState<Note[]>([])
  const [publicNotes, setPublicNotes] = useState<PublicNote[]>([])
  const [message, setMessage] = useState('')

  // Anyone, signed in or not, can read public notes (anon role + RLS policy).
  const loadPublic = useCallback(async () => {
    const { data, error } = await backend()
      .from('notes')
      .select('id, title, body, created_at')
      .eq('is_public', true)
      .order('created_at', { ascending: false })
      .limit(20)
    if (error) return setMessage(error.message)
    setPublicNotes(data ?? [])
  }, [])

  // RLS returns public notes too, so filter to the signed-in user's own rows.
  const loadMine = useCallback(async (userId: string) => {
    const { data, error } = await backend()
      .from('notes')
      .select('id, title, body, is_public, created_at, owner_id')
      .eq('owner_id', userId)
      .order('created_at', { ascending: false })
    if (error) return setMessage(error.message)
    setMyNotes(data ?? [])
  }, [])

  const [userId, setUserId] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    await loadPublic()
    if (userId) await loadMine(userId)
  }, [loadPublic, loadMine, userId])

  useEffect(() => {
    backend()
      .auth.getSession()
      .then(async ({ data }) => {
        const user = data.session?.user
        setEmail(user?.email ?? null)
        setUserId(user?.id ?? null)
        await loadPublic()
        if (user) await loadMine(user.id)
      })
      .finally(() => setReady(true))
  }, [loadPublic, loadMine])

  async function signUp(form: FormData) {
    const { error } = await backend().auth.signUp.email({
      email: String(form.get('email')),
      password: String(form.get('password')),
      name: String(form.get('email')).split('@')[0],
    })
    if (error) return setMessage(error.code ?? 'Sign-up failed')
    location.reload()
  }

  async function signIn(form: FormData) {
    const { error } = await backend().auth.signIn.email({
      email: String(form.get('email')),
      password: String(form.get('password')),
    })
    if (error) return setMessage(error.code ?? 'Sign-in failed')
    location.reload()
  }

  async function signOut() {
    await backend().auth.signOut()
    location.reload()
  }

  async function addNote(form: FormData) {
    // owner_id comes from the column default auth.uid(); the client never sends it.
    const { error } = await backend()
      .from('notes')
      .insert({
        title: String(form.get('title')),
        body: String(form.get('body') ?? ''),
        is_public: form.get('is_public') === 'on',
      })
    if (error) return setMessage(error.message)
    setMessage('')
    await refresh()
  }

  async function togglePublic(note: Note) {
    const { error } = await backend()
      .from('notes')
      .update({ is_public: !note.is_public })
      .eq('id', note.id)
    if (error) return setMessage(error.message)
    await refresh()
  }

  async function deleteNote(id: number) {
    const { error } = await backend().from('notes').delete().eq('id', id)
    if (error) return setMessage(error.message)
    await refresh()
  }

  if (!ready) return <main className="wrap"><p>Loading…</p></main>

  return (
    <main className="wrap">
      <header className="top">
        <h1>Amplify Notes</h1>
        {email && (
          <div className="who">
            <span>{email}</span>
            <button onClick={signOut}>Sign out</button>
          </div>
        )}
      </header>

      {!email ? (
        <form action={signUp} className="card">
          <h2>Sign up or sign in</h2>
          <input name="email" type="email" placeholder="Email" required autoComplete="email" />
          <input name="password" type="password" placeholder="Password (8+ characters)" required minLength={8} autoComplete="current-password" />
          <div className="row">
            <button>Sign up</button>
            <button formAction={signIn}>Sign in</button>
          </div>
        </form>
      ) : (
        <section className="card">
          <h2>My notes</h2>
          <form action={addNote} className="stack">
            <input name="title" placeholder="Title" required maxLength={120} />
            <textarea name="body" placeholder="Write something…" maxLength={5000} rows={3} />
            <label className="check"><input name="is_public" type="checkbox" /> Make public</label>
            <button>Add note</button>
          </form>
          <ul className="list">
            {myNotes.map((n) => (
              <li key={n.id}>
                <div>
                  <strong>{n.title}</strong> <span className={n.is_public ? 'tag pub' : 'tag'}>{n.is_public ? 'public' : 'private'}</span>
                  {n.body && <p>{n.body}</p>}
                </div>
                <div className="row">
                  <button onClick={() => togglePublic(n)}>{n.is_public ? 'Make private' : 'Make public'}</button>
                  <button onClick={() => deleteNote(n.id)}>Delete</button>
                </div>
              </li>
            ))}
            {myNotes.length === 0 && <li className="muted">No notes yet.</li>}
          </ul>
        </section>
      )}

      {message && <p className="error" role="alert">{message}</p>}

      <section className="card">
        <h2>Public notes</h2>
        <ul className="list">
          {publicNotes.map((n) => (
            <li key={n.id}>
              <div>
                <strong>{n.title}</strong>
                {n.body && <p>{n.body}</p>}
              </div>
            </li>
          ))}
          {publicNotes.length === 0 && <li className="muted">Nothing public yet.</li>}
        </ul>
      </section>
    </main>
  )
}
