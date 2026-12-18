# Building Desk

FastAPI serves tenants and facility staff in one building. Run commands from the repository root in a fresh terminal. Python 3.13 and uv are used below.

[Design and security](DESIGN.md)

## Quick start with Docker

Start Docker Desktop or Colima. From the project root, build the image and run the stack. These two commands also work on Macs without the Buildx plugin.

```sh
# Create the private password once per new database volume.
if [ ! -e .env ]; then
  (umask 077 && echo "PGPASSWORD=$(openssl rand -hex 32)" > .env)
fi
docker build -t building-desk:local .
docker compose up -d --no-build --wait
docker compose logs --no-log-prefix api | grep -E '^(tenant|manager)[12] '
```

Keep .env private. PostgreSQL reads its initial password when creating the volume. Changing the file alone does not rotate an existing password. After creating .env, with Buildx you can instead use `docker compose up -d --build --wait`. Save the generated demo passwords privately on first startup. They appear in the local API logs only when the accounts are created. Never share those logs. Use manager1 or manager2 on the [portal](http://127.0.0.1:8001/) and tenant1 or tenant2 on mobile. Check [health](http://127.0.0.1:8001/health) and [API docs](http://127.0.0.1:8001/docs).

Docker runs FastAPI and the compiled portal together, plus PostgreSQL, Redis and a Celery worker. Run the tenant app separately with Node 22.18+ and an emulator.

```sh
cd mobile
test -e .env || echo 'EXPO_PUBLIC_API_URL=https://building-desk.onrender.com/api/' > .env
npm ci
npm start
```

Press a for Android or i for iOS. Docker uses its own database. If port 8001 already serves local SQLite, prefix the Compose start command with `DESK_PORT=8002`. Open http://127.0.0.1:8002 for the local portal. The command above connects to Render, which uses a separate database. To use Docker with mobile, configure an HTTPS endpoint for the Docker API in mobile/.env. Restart Expo and sign in again. Run `docker compose stop` to stop the stack and `docker compose start` to resume it. Keep the volumes to preserve data. For a source-only installation follow the steps below.

## Manager access for local SQLite

After database setup, open a new terminal in the project root. Run `cd backend`, then `source .venv/bin/activate`. Use `python manager.py create` for a new manager or `python manager.py reset` for an existing manager such as manager1. Type a username and enter a private 12-256 character password twice. Reset signs out old sessions. Both commands are restricted to local desk.sqlite3. These accounts have no email. Sign in at http://localhost:5173. Public signup creates tenants only.

## Start locally

```sh
cd backend
uv venv --python 3.13
uv pip install -r requirements.txt
source .venv/bin/activate
alembic upgrade head
python seed.py
python -m uvicorn main:app --reload --port 8001
```

Skip both uv commands when the environment is already installed. The default database is backend/desk.sqlite3. The seed command prints random passwords for new accounts only. Save them privately. Tenant accounts are tenant1 and tenant2. Facility accounts are manager1 and manager2.

For PostgreSQL and Redis, start Docker and run `docker compose up -d --wait db redis` from the repository root. Inside backend, before running Alembic, seed or Uvicorn, run the following in each terminal using those services.

```sh
set -a
source ../.env
source .env.example
set +a
```

Use a dedicated empty database for this project. DATABASE_URL overrides the PG variables. Use a long random JWT_SECRET from the environment for multiple workers. Local development generates a temporary signing key, so reloads invalidate access tokens. Never commit credentials.

## Run the two clients

Keep the backend terminal running. Use Node 22.18 or newer. In two more terminals starting in the repository root, run these commands. Skip npm ci after the first install unless the lockfile changed.

**Facility portal**

```sh
cd web
npm ci
npm run dev
```

Open the Vite URL (normally http://localhost:5173). Sign in as manager1. The Vite development server forwards /api to FastAPI on 127.0.0.1 port 8001. A deployed portal needs HTTPS and a same-origin /api reverse proxy.

**Tenant app**

```sh
cd mobile
test -e .env || echo 'EXPO_PUBLIC_API_URL=https://building-desk.onrender.com/api/' > .env
npm ci
npm start
```

This starts Expo. Use an Expo Go version compatible with SDK 54. Press a to open the Android emulator or i for the iOS simulator with Xcode installed. You can also scan the QR code with Expo Go on a compatible phone.

Set EXPO_PUBLIC_API_URL in mobile/.env to the HTTPS API address ending in /api/. The mobile app requires this setting on every device. Restart Expo after changes. Never put secrets in this file. Use the portal connected to the same backend as the phone.

**Demo and manual checks**

1. Sign in as tenant1. Submit a request for a leaking tap. Its card starts at Open. Close and reopen the app to check session restoration.
2. Click Refresh on the portal. Select the request and choose Amit (Plumber). The selection saves immediately. Click Start work.
3. Pull down on the tenant list. Check that the status is In progress. Click Mark resolved on the portal and pull again. Check that the mobile card says Resolved.
4. Sign out and restart the mobile app. Confirm the sign-in screen returns. Sign in as tenant2 and confirm the first tenant's record is hidden. Try a tenant login in the portal and check that it is refused.
5. For a network test, stop FastAPI while submitting a new request. Restart it, retry from the same form and check that the list contains one copy. The form's UUID lasts until the form closes. Restarting the app discards unsent drafts.

Run npm run build in web and npm run check in mobile for TypeScript checks. Use npm run android or npm run ios to test the native app.

## Walk through a request in Swagger

Visit [interactive API docs](http://127.0.0.1:8001/docs). Expand a route and click Try it out, then Execute.

1. POST /api/auth/login/ using tenant1 and the generated password. Copy the access value without quotes. Click Authorize and paste only the token. GET /api/auth/me/ confirms your role.
2. POST /api/tickets/ with Idempotency-Key header `550e8400-e29b-41d4-a716-446655440000` and body `{"title":"Broken AC","location":"Flat 302","description":"No cooling"}`. Save the returned ticket id. Expect 201. Repeat unchanged for 200 and the same id. Changing the data under the same key returns 409. Generate a fresh UUID for each new request.
3. Log in as manager1. In Authorize clear the tenant token and enter the manager access token. GET /api/staff/ for technician IDs. GET /api/tickets/?status=open for unassigned requests.
4. PATCH /api/tickets/{ticket_id}/ with only `{"assigned_to":3}`, substituting a real member ID. Send two more PATCH requests with `{"status":"in_progress"}` then `{"status":"done"}`. Completed requests are closed.
5. Authorize as tenant1 again. GET /api/tickets/{ticket_id}/ shows done. GET /api/tickets/summary/ counts only your own open tickets.
6. POST /api/auth/refresh/ with `{"refresh":"YOUR_REFRESH_TOKEN"}` to replace both tokens. POST /api/auth/logout/ with the latest refresh token in the same format to revoke it. Discard both locally. Access tokens last ten minutes. Refresh tokens last one day per issuance. Swagger's logout button only clears its local authorization.

Codex assisted with the API, mobile app, portal, testing and documentation.

## Free hosted demo with Render

The root Dockerfile builds React and serves its compiled files alongside FastAPI. render.yaml requests one free web service and one free PostgreSQL database. No custom domain or separate web host is needed. Use synthetic data only. DESK_WEB_ONLY=1 processes photos during submission and disables welcome emails and password recovery. This avoids a separate paid worker. Signed-in password changes still work.

1. Push the project to GitHub with both package lockfiles. Keep .env files, local databases and passwords out of Git.
2. In the Render dashboard choose New → Blueprint, authorize this repository and select main. Review the two free plans before applying. If a free database is unavailable, stop before selecting any paid plan.
3. Open the assigned HTTPS URL once the service is live. The portal lives at / and the interactive API at /docs. Under the web service's Environment settings find TENANT1_PASSWORD for tenant1 and MANAGER1_PASSWORD for manager1. The seed command reads them only when creating new accounts. Replacing an environment value later does not reset a database password.
4. Set EXPO_PUBLIC_API_URL in mobile/.env to the assigned URL plus /api/ including the trailing slash. Restart Expo with npx expo start --clear after changing mobile/.env. Only public settings belong in the mobile config.
5. The hosted portal already uses the same backend. To use a local portal against hosted data, set API_TARGET in web/.env to the HTTPS origin without /api/ and restart Vite. Remove API_TARGET from web/.env to restore the local web proxy.
6. Free services sleep after idle periods. Open the portal before the demo and wait for it to load. Free Render PostgreSQL expires after 30 days. See https://render.com/docs/free for limits.

## Local onboarding, recovery and photos

When upgrading an existing checkout, update backend dependencies with `uv pip install -r requirements.txt` inside backend and run `alembic upgrade head`. Run `npm ci` in mobile and web when dependencies change.

Start one more terminal from the project root for the photo and email worker.

```sh
cd backend
source .venv/bin/activate
python -m celery -A tasks:app worker --pool=solo --without-heartbeat --without-gossip --without-mingle
```

The default broker uses a separate local queue.sqlite3. With SMTP_HOST unset, the worker creates private .eml files in backend/.mail. Open the most recent file in a text editor. Never share the folder or a reset code. Clean up old previews after testing. No mail goes to an external inbox in this mode. Real delivery requires a separate worker, shared broker and database, and worker-only SMTP_HOST, SMTP_USER, SMTP_PASSWORD and MAIL_FROM settings. The Render demo processes photos inline and disables email tasks.

1. Open Create account on mobile. Choose a unique username, a test email such as alex@example.com and a password of 12 or more characters. Registration always creates a tenant. Confirm that the worker created a welcome email.
2. Sign in and open Profile to change the password. This signs out existing sessions. To recover access, use Forgot password on the login page. For local terminal OTP mode, create an empty backend/.env.local-otp file (already enabled on this Mac). Run FastAPI in an interactive terminal with the default local SQLite database. Read the 6-digit OTP in that terminal. Each new request replaces the previous OTP, and five incorrect attempts invalidate it. Restarting FastAPI invalidates pending terminal codes. Keep this mode off on shared servers. Without that file, recovery uses Celery and a 32-character code in the latest reset preview. It expires after 15 minutes and works once. Legacy demo accounts without an email can change passwords while signed in but cannot use email recovery.
3. Create a request with a JPEG or PNG. The server accepts up to 3 MiB and 16 megapixels, then stores the original privately until Celery replaces it with a metadata-free JPEG. Refresh the list to see the result. If the worker stops, restart it. For missed jobs after a broker failure, run `python -m tasks` from the activated backend terminal. A hosted setup needs a separate worker sharing the broker and database. Only the ticket owner and facility team can fetch it. Avoid including faces or identity documents.
4. Resolve the request in the portal. Pull down to refresh on mobile, then select Resolved. Check that a different tenant cannot see this request. Only facility staff can see all tickets.

If port 8081 is occupied, use `npm start -- --localhost --port 8083 --android` in mobile. For local testing only. Before public signup add address verification, request throttling, upload limits at the reverse proxy, and monitored mail delivery.

## Optional AI suggestions

1. Create a free-tier Gemini API key in [Google AI Studio](https://aistudio.google.com/apikey). Use a project without billing for a free demo.
2. For Docker, add GEMINI_API_KEY to the private root .env, rebuild and run Compose as above. For direct Python development, export the variable in the API terminal before starting Uvicorn. For Render, set it in the web service's Environment settings after deploying the updated code. Keep this key out of Git, Expo, Vite and screenshots.
3. Sign in as a manager and select an unresolved request with no saved review. Click **Suggest with AI**, check the choices and click **Save review**. Try a fictional complaint such as "AC not cooling". Only maintenance keywords go to Gemini. Review the original text because filtering can lose details.
4. Without a key or if Gemini fails, choose both values manually. See [DESIGN.md](DESIGN.md) for limits and privacy.
