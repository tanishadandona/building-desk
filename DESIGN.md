# Building Desk design

## Scope and data

One building shares a maintenance queue. Tenants sign in on mobile. Facility managers sign in on the web. Technicians are assignment records without login access. A manager updates progress on their behalf.

| Table | Purpose |
| --- | --- |
| users | Stores the role, profile, password hash and session version. Technicians have a name and trade. |
| tickets | owner_id links to the tenant. assigned_to links to a technician. A ticket has a location, description, status, timestamps and optional private photo. |
| refresh_tokens | Stores one digest and expiry per refresh token, linked to a user. |

Every setup uses PostgreSQL: Docker locally and a managed database on Render. A manager update locks its ticket row while checking the next status. Alembic keeps schema changes reproducible. Redis caches a tenant's open count for 60 seconds. Writes invalidate that count after commit. The API falls back to SQL if the cache is unavailable.

## HTTP API

Paths below start with /api/. Invalid fields return 422. Missing or expired authentication returns 401 on protected routes. Forbidden role actions return 403.

| Method and path | Behaviour |
| --- | --- |
| POST auth/signup/ and auth/login/ | Create a tenant or issue tokens. Duplicate accounts return 409. Invalid credentials return 401. |
| GET auth/me/ | Return the signed-in profile. |
| POST auth/refresh/ and auth/logout/ | Consume a refresh token once to rotate or revoke it. |
| POST auth/change-password/ | Change the password while signed in. A wrong current password returns 400. All sessions are signed out. |
| GET tickets/ and tickets/summary/ | Filter and paginate visible tickets or count the tenant's open tickets. |
| POST tickets/ | Create a ticket. The response is 201 on creation or 200 on an identical retry. |
| GET tickets/{id}/ and tickets/{id}/photo/ | Return details or a ready image. Hidden or missing records return 404. |
| GET staff/ and PATCH tickets/{id}/ | Managers choose a technician and advance open to assigned, in_progress and done. Invalid transitions return 422. Closed requests return 409. |

## Security and reliability

FastAPI validates inputs, verifies the signed access token and checks the current role and account version in the database. Public signup always creates tenants. Queries scope tenants to their own rows before counting, filtering or fetching a photo. Passwords use Argon2 hashing. The ten-minute access token stays in memory. Refresh tokens last one day per issuance and rotate after use. Mobile persists the refresh token in Expo SecureStore. The web client uses memory only. Password changes revoke existing sessions. Hosted secrets come from environment variables. Local seed logs contain initial demo credentials and must stay private.

The mobile form retains a UUID for retries while it is open. A unique database constraint on owner_id and retry_key handles simultaneous inserts. The API compares fields and the photo digest after a conflict. Different content with the same key returns 409. Closing the form discards its key and draft.

The API validates JPEG and PNG uploads before saving. The Celery worker receives a ticket ID and replaces the private original with a resized JPEG stripped of metadata. A pending original can retain metadata until processing finishes. The web-only deployment processes photos inline. Tests cover access isolation, token rotation, assignment rules, duplicate submissions and photo permissions.

## Before releasing to 5,000 tenants

Use separate staging and production databases, signing secrets and HTTPS endpoints. Keep Apple signing credentials and Android upload keys in protected CI storage. Test signed builds through TestFlight and Play internal testing. Roll out in stages, monitor crashes, API errors, latency and queue age, and pause rollout on regressions.

Add request throttling, email-based password recovery once a mail service is available, private object storage, backup restore drills and load tests. Check query plans before adding indexes for tenant and status filters. Replace log-based demo credentials with secure invitations. With another week, prioritise retry recovery for stalled jobs, automated mobile and browser tests and accessible error states. Offline drafts and push notifications are outside this demo.


## Assumptions and deliberate shortcuts

- One building. Tenants sign up themselves and are always tenants; managers are created from the command line (`manager.py`), never through the API.
- Technicians are records to assign work to. A manager moves a request through its steps on their behalf.
- No forgot-password flow. Without a mail service a reset code cannot be delivered safely, so it was left out. Signed-in users can change their password, and a manager's password can be reset with `manager.py reset`.
- Demo passwords are random and printed once in the local logs instead of being stored in the code.
- The free Render deployment has no background worker, so photos are compressed during the request there.
- Managers click Refresh to see new requests; there is no live push.

## Optional AI review

A manager can call POST /api/tickets/{id}/suggest/ before saving a review. FastAPI selects up to 40 words from a maintenance vocabulary, excluding other text, photos and account fields. Gemini 3.1 Flash-Lite suggests category and priority. Filtering may lose context. Managers check the original complaint, correct mistakes and save through PUT /api/tickets/{id}/review/. Suggestions never change assignment or status.

The demo limits calls to five per minute per API process (429). This is not a billing cap. Missing configuration, timeouts and invalid results return 503. Manual review works independently. Use synthetic complaints and a free-tier key without billing for the demo.
