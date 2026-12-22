# Authentication is closed email/password with first-run setup

**Status**: Accepted.

The runtime requires a signed-in session for every data route and the run-event
WebSocket. Accounts are created only by first-run setup (administrator) or
through the account store; public sign-up and HTTP administrator endpoints are
disabled.

## Context

The runtime API can create, cancel, and schedule runs and read their outputs and
logs, so an unauthenticated deployment is unsafe. The intended default is a
single-tenant, administrator-managed Worker, not an open multi-tenant service.
Public sign-up would let any visitor create an account and reach the API.
Requiring a manual migration or database seeding before first login makes a
fresh starter harder to use.

## Decision

- Use Better Auth with email/password on the main D1 database, with its admin
  plugin (`admin` and `user` roles) and session cookies.
- Disable public sign-up. Expose only sign-in, sign-out, get-session, and status
  endpoints from Better Auth; account creation and administrator endpoints are
  unreachable over HTTP.
- First-run setup is the sole account-creation path. `POST /api/auth/setup`
  accepts `{ setupKey, email, password }` only while no user exists, validates
  the one-time `BADAG_SETUP_KEY` in constant time, creates the account with role
  `admin`, and creates no session. It returns `401` for a wrong key, `409` once
  setup is complete, and `503` when setup or auth configuration is missing.
- `GET /api/auth/status` is public and reports `{ setupConfigured, setupRequired,
  user }`. All other `/api/*` data routes require a valid session; run-event
  WebSocket upgrades also require a same-origin `Origin` when present.
- `/api/docs`, `/api/openapi.json`, and auth status/sign-in/sign-out/get-session
  stay public. `BETTER_AUTH_SECRET` is required and must be at least 32
  characters; the setup key is a separate Worker secret.

## Consequences

- Operators must set `BETTER_AUTH_SECRET` and `BADAG_SETUP_KEY` before first run
  and on deployment; missing configuration returns `503` or reports setup as
  unconfigured.
- The dashboard can funnel every route to setup until the first account exists,
  then to login, and expose sign-out in the sidebar.
- There is no self-service registration or HTTP user administration; managing
  additional accounts requires a future admin surface or direct account-store
  access.
- Setup claim bookkeeping plus the one-user check makes concurrent setup
  submissions resolve to one account.

## Considered options

- **Cloudflare Access in front of the Worker.** Rejected as the default:
  external identity configuration per deployment, and it does not cover local
  dev without setup.
- **Open sign-up.** Rejected: API access mutates and inspects runs; the default
  deployment is administrator-managed.
- **User accounts created by a CLI migration step.** Rejected: adds a manual
  pre-deploy step; the one-time setup key keeps first run self-contained.
- **API keys instead of sessions.** Rejected for the dashboard: browser flows
  and same-origin WebSockets fit cookie sessions directly; API keys can be added
  later without changing the model.

