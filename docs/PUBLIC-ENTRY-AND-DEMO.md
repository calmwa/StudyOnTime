# Welcome page and public preview

Anonymous visitors to `/` see the welcome page with links to `/sign-in` and
`/sign-up`. Signed-in students keep their existing dashboard at `/`, including
assignment notification links. `/dashboard` also requires a real student session.
`/welcome` always shows the introduction. Clerk continues to handle personal
account creation, verification, sign-in, and password recovery.

The normal dashboard has no Demo/Live switch. New hosted accounts have empty
course lists until they connect Canvas. Automatic local test seeding is limited
to the explicitly configured development identity.

## Share the preview

After deploying this revision, share `/demo` on your site's domain:

- Username: `demo`
- Password: `CoursePilotDemo!`

These are intentionally public preview credentials, displayed on the demo login
page. They are not a Clerk account or credentials for any student tenant.

The preview includes three fictional courses with internally calculated grades,
upcoming and overdue assignments, zero-point practice, assignment descriptions,
study tasks, and sample late-work policies. Visitors can open assignment details,
try grade simulations, add/complete tasks, and use a focus timer. Changes exist
only in the current browser view and reset on refresh. Sample assignments have
no fabricated live Canvas links.

Canvas connections, saved plans, notifications, and AI requests require a real
account. The preview does not read or seed the database, send personal-data API
requests, or consume OpenAI credits. It also works while a real student is signed
in, without modifying that student's session or data.

## Deployment and security

Deploy the updated project through your existing Vercel Git workflow. No database
migration, Clerk demo-user provisioning, or additional environment variable is
required. Keep the existing production `AUTH_SESSION_SECRET` (at least 32
characters) and Clerk configuration.

Preview sessions expire after two hours and use an HttpOnly, SameSite=Lax cookie
scoped to `/demo`, with Secure enabled in production. Preview signatures use a
separate format and signing context so they cannot become student sessions.
Login and logout enforce the existing same-origin rule. Exit preview clears only
the preview cookie, leaving real Clerk sessions intact.

The local developer launcher deliberately keeps its existing test identity, so
visit `/welcome` to review the introduction locally. Production anonymous visitors
see it automatically at `/`.

Relevant Clerk redirect behavior: https://clerk.com/docs/guides/development/customize-redirect-urls
