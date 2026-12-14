# Amplify Notes: an AWS Amplify Gen 3 proof of concept

A small Next.js app on the new AWS Amplify (the developer guide calls it Amplify Gen 3), announced at re:Invent 2026. It shows:

- **Hosting** for a Next.js app, built with `@aws-amplifygen3/adapter-nextjs`
- **Auth**: email and password sign-up and sign-in (managed Better Auth)
- **Managed Postgres** with schema changes as **SQL migrations** committed in `migrations/`
- **Row-level security (RLS)**: each user reads and writes only their own notes; anyone, even signed out, can read notes marked public
- **Data API** (PostgREST-compatible) through `@aws-amplifygen3/backend-client-js`
- **Environments**: `preview` and `production`, each with its own database and users

## Project layout

| Path | What it is |
| --- | --- |
| `amplify.jsonc` | Amplify app config: build settings, environments, backend. Commit it. No secrets in it. |
| `migrations/` | SQL migrations, applied in name order on every deploy. Never edit one that has been applied; add a new one. |
| `lib/backend.ts` | One shared backend client, built from `AMPLIFY_BACKEND_URL` and `AMPLIFY_BACKEND_PUBLISHABLE_KEY`. |
| `app/page.tsx` | The UI: sign up / sign in, my notes, public notes. |
| `tests/rls.test.mjs` | Fast offline check of the migrations and RLS rules on PGlite (stubbed auth). |
| `.github/workflows/ci.yml` | Lint, type-check, RLS check and build on every push and pull request. No AWS credentials. |

Not committed (already in `.gitignore`): `.amplify/` (build output), `.secrets/` and `amplify.local.json` (local database password and machine state).

## The access rules

| Who | Private notes | Public notes |
| --- | --- | --- |
| Owner | read, write, delete | read, write, delete |
| Another signed-in user | nothing | read |
| Signed-out visitor | nothing | read (without `owner_id`) |

Two migrations build this, to show schema evolution:

1. `create_notes`: the table, owner-only policies, and column-level grants so clients can't set `owner_id`.
2. `public_notes`: adds `is_public` with a constant default (safe on a table with rows) and replaces the select policy with "public or own".

## Run it

Prerequisites: AWS CLI v2 (with `aws amplifygen3`), Node.js 24 (AWS recommends the latest LTS), Docker or Finch running.

```bash
npm ci
npm run test:rls              # offline check of migrations + RLS
aws amplifygen3 local run     # local backend in Docker + Next.js dev server, no AWS credentials needed
```

Open http://localhost:3000. Note: the local backend and the offline check use separate stand-ins; always also test policies through the Data API (see AWS's "Secure your data" page).

## Deploy

```bash
aws login                                  # or: aws sso login
aws sts get-caller-identity                # check who you are signed in as
aws amplifygen3 deploy                     # preview environment: creates the app + backend on first run
aws amplifygen3 db lint --env preview --level error   # audit RLS on the deployed database
aws amplifygen3 deploy --env production    # only after checking preview
```

Stay on the free Basic plan: 25 apps and 2 backends; a backend that hasn't been used for 7 days is paused (resume with `aws amplifygen3 backend resume`). Check the pricing page for current limits.

Clean up when you're done (permanent, deletes every environment's database and users):

```bash
aws amplifygen3 app delete --app amplify-notes --yes
```

## Sources

- AWS Amplify developer guide: https://docs.aws.amazon.com/amplify/latest/userguide/welcome.html
- Tutorial, full-stack app: https://docs.aws.amazon.com/amplify/latest/userguide/getting-started-tutorial-fullstack.md
- Secure your data (RLS): https://docs.aws.amazon.com/amplify/latest/userguide/backend-rls.md
- Tables and migrations: https://docs.aws.amazon.com/amplify/latest/userguide/backend-data.md
- Pricing: https://aws.amazon.com/amplify/pricing/
