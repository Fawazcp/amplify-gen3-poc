import { createClient } from '@aws-amplifygen3/backend-client-js'

// One shared client per browser tab. The SDK appends /auth and /rest to the backend URL.
let client: ReturnType<typeof createClient> | undefined

export function backend() {
  const url = process.env.AMPLIFY_BACKEND_URL
  const key = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY
  if (!url || !key) {
    throw new Error(
      'Backend is not configured. Run the app with `aws amplifygen3 local run`, or deploy it with `aws amplifygen3 deploy`.',
    )
  }
  client ??= createClient(url, key)
  return client
}

export type Note = {
  id: number
  title: string
  body: string
  is_public: boolean
  created_at: string
  owner_id: string
}
