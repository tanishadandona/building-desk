# Building Desk

A maintenance request system for one building.

- **Tenants** report problems from the mobile app, such as a leaking tap or a broken AC, and can attach a photo.
- **Facility managers** use the web portal to review requests, assign a technician and mark the work as done.
- **Technicians** are records that requests are assigned to. They don't sign in.

Learn more: [Design and security](DESIGN.md)

## Live demo

Try it online without installing anything:

| What | Link |
|---|---|
| Web portal (managers) | https://building-desk.onrender.com |
| API docs (Swagger) | https://building-desk.onrender.com/docs |
| Health check | https://building-desk.onrender.com/health |

> The demo runs on Render's free plan. If it has been idle, the first load can take up to a minute while it wakes up. Demo logins are shared privately on request.

**If the live demo is down** (free hosting can sleep, restart or expire), run everything on your own computer instead. It takes a few minutes:

- **Easiest:** [Run with Docker](#run-with-docker-recommended). One command starts the API, database, worker and portal.
- **To edit code:** [Run the code directly](#run-the-code-directly). The API runs with uvicorn on http://127.0.0.1:8001.
- **Mobile app:** [Run the mobile app](#run-the-mobile-app) and point it at your local API.

---

## Screenshots

Tenant app on an Android emulator (Pixel 8a): sign in, raise a request, then follow it as the facility team assigns and resolves it.

| Sign in | New request | Submitted | In progress | Resolved |
|---|---|---|---|---|
| <img src="screenshots/01-sign-in.png" width="160"> | <img src="screenshots/02-new-request.png" width="160"> | <img src="screenshots/03-request-submitted.png" width="160"> | <img src="screenshots/04-in-progress.png" width="160"> | <img src="screenshots/05-resolved.png" width="160"> |

---

## Contents

1. [Live demo](#live-demo)
2. [Screenshots](#screenshots)
3. [Tech stack](#tech-stack)
4. [Project structure](#project-structure)
5. [What you need](#what-you-need)
6. [Run with Docker (recommended)](#run-with-docker-recommended)
7. [Run the code directly](#run-the-code-directly)
8. [Run the mobile app](#run-the-mobile-app)
9. [Try it out](#try-it-out)
10. [Optional features](#optional-features)
11. [Deploy to Render (free)](#deploy-to-render-free)
12. [Test the API in Swagger](#test-the-api-in-swagger)
13. [Run the tests](#run-the-tests)
14. [Troubleshooting](#troubleshooting)
15. [How the code works](#how-the-code-works)

---

## Tech stack

| Part | Built with |
|---|---|
| API | Python 3.13, FastAPI, SQLAlchemy, Alembic, Pydantic |
| Database | PostgreSQL 17 |
| Background jobs | Celery (photo compression and emails) |
| Cache and job queue | Redis |
| Web portal | React, Vite, TypeScript |
| Mobile app | React Native, Expo SDK 54, TypeScript |
| AI (optional) | Google Gemini |

## Project structure

```
building-desk/
├── backend/        API, database models, background jobs and tests
├── web/            Facility portal for managers (React)
├── mobile/         Tenant app (Expo)
├── shared/         Code shared by the web portal and mobile app
├── Dockerfile      Builds the API and the portal into one image
├── compose.yaml    Runs the API, worker, PostgreSQL and Redis together
└── render.yaml     Free hosting setup for Render
```

## What you need

| Tool | When you need it |
|---|---|
| [Git](https://git-scm.com/downloads) | Always |
| [Docker Desktop](https://www.docker.com/products/docker-desktop/) (or Colima on a Mac) | To run with Docker |
| [Python 3.13](https://www.python.org/downloads/) and [uv](https://docs.astral.sh/uv/getting-started/installation/) | To run the code directly |
| [Node.js 22.18+](https://nodejs.org/) | For the mobile app, and for the portal when running the code directly |
| Android emulator, iOS simulator (Mac only) or [Expo Go](https://expo.dev/go) on a phone | For the mobile app |

Then download the code:

```sh
git clone https://github.com/tanishadandona/building-desk.git
cd building-desk
```

> Run all commands from the `building-desk` folder unless a step says otherwise.

---

## Run with Docker (recommended)

One setup runs the API, the web portal, PostgreSQL, Redis and the background worker.

**1. Start Docker.** Open Docker Desktop, or run `colima start`.

**2. Create a private `.env` file.** This makes a random database password the first time and does nothing after that.

```sh
if [ ! -e .env ]; then
  (umask 077 && echo "PGPASSWORD=$(openssl rand -hex 32)" > .env)
fi
```

**3. Build and start.** The first build takes a few minutes.

```sh
docker build -t building-desk:local .
docker compose up -d --no-build --wait
```

**4. Get the demo passwords.** These are printed only once, the first time the accounts are created. Save them somewhere private.

```sh
docker compose logs --no-log-prefix api | grep -E '^(tenant|manager)[12] '
```

**5. Open the app.**

| What | On your computer | Live demo | Sign in as |
|---|---|---|---|
| Web portal | http://127.0.0.1:8001 | https://building-desk.onrender.com | `manager1` |
| API docs | http://127.0.0.1:8001/docs | https://building-desk.onrender.com/docs | |
| Health check | http://127.0.0.1:8001/health | https://building-desk.onrender.com/health | |

Your local app and the live demo have separate data and passwords.

**6. Start the mobile app** by following [Run the mobile app](#run-the-mobile-app).

### Seeded sign-ins

| Username | Role | Signs in to |
|---|---|---|
| `tenant1`, `tenant2` | Tenant | Mobile app |
| `manager1`, `manager2` | Facility manager | Web portal |
| Rahul (Electrician), Amit (Plumber), Rohit (AC Technician) | Technician | Cannot sign in; managers assign requests to them |

Passwords are generated randomly on first start, so none are stored in the code. Step 4 prints them. If you lose them, see [Troubleshooting](#troubleshooting).

### Useful Docker commands

| Task | Command |
|---|---|
| Check status | `docker compose ps` |
| See logs | `docker compose logs -f api` (or `worker`) |
| Stop | `docker compose stop` |
| Start again | `docker compose start` |
| Apply code changes | Repeat step 3 |
| Remove containers but keep data | `docker compose down` |
| Delete everything, including data | `docker compose down -v` |

> Port 8001 busy? Start with `DESK_PORT=8002 docker compose up -d --no-build --wait` and use port 8002 in the links.

---

## Run the code directly

Use this to edit code and see changes straight away. The API, worker and portal run on your computer, and only PostgreSQL and Redis run in Docker.

### Step 1: Start PostgreSQL and Redis

Do Docker steps 1 and 2 above (start Docker and create `.env`), then:

```sh
docker compose up -d --wait db redis
```

> If the full Docker stack is already running, stop its API first with `docker compose stop api worker`. Otherwise port 8001 is taken and the local API can't start.

### Step 2: Load the settings in each backend terminal

The API and worker read the database and Redis addresses from these files. Run this **every time you open a backend terminal**:

```sh
cd backend
set -a; source ../.env; source .env.example; set +a
```

> Using your own PostgreSQL instead of Docker? Change `PGHOST`, `PGPORT`, `PGUSER` and `PGDATABASE` in `backend/.env.example`, and put `PGPASSWORD` in the root `.env`.

Then open **3 terminals**.

### Terminal 1: API (uvicorn)

After Step 2, run:

```sh
uv venv --python 3.13              # first time only
uv pip install -r requirements.txt # first time only
source .venv/bin/activate
alembic upgrade head               # create or update the database tables
python seed.py                     # create the demo accounts
python -m uvicorn main:app --reload --port 8001
```

- `seed.py` prints the passwords for `tenant1`, `tenant2`, `manager1` and `manager2` the first time only. Save them.
- Check that it works: http://127.0.0.1:8001/health shows `{"status":"ok"}`. Swagger is at http://127.0.0.1:8001/docs.
- `main:app` is the `app` object in `backend/main.py`. `--reload` restarts the server when you save a file. `--port 8001` is the port it listens on.
- To point the mobile app at this server, set `EXPO_PUBLIC_API_URL=http://10.0.2.2:8001/api/` in `mobile/.env` and restart Expo. The web portal already uses it by default.

**Next time**, from the project root:

```sh
docker compose up -d --wait db redis
cd backend
set -a; source ../.env; source .env.example; set +a
source .venv/bin/activate
python -m uvicorn main:app --reload --port 8001
```

### Terminal 2: Background worker

This compresses uploaded photos. After Step 2, run:

```sh
source .venv/bin/activate
python -m celery -A tasks:app worker --pool=solo --without-heartbeat --without-gossip --without-mingle
```

- The app works without the worker, but photos stay "pending" until it runs.

### Terminal 3: Web portal

```sh
cd web
npm ci        # first time only
npm run dev
```

Open http://localhost:5173 and sign in as `manager1`.

- The portal sends `/api` calls to `API_TARGET` in `web/.env` (copy it from `web/.env.example`). The default is the local API, `http://127.0.0.1:8001`. Set it to `https://building-desk.onrender.com` to use live data instead.

### Manager accounts

Use these to create a new manager or reset a manager's password. They work only with a PostgreSQL database on your own computer, never on Render. After Step 2, run:

```sh
source .venv/bin/activate
python manager.py create   # new manager
python manager.py reset    # new password for an existing manager
```

---

## Run the mobile app

```sh
cd mobile
test -e .env || echo 'EXPO_PUBLIC_API_URL=http://10.0.2.2:8001/api/' > .env   # first time only
npm ci                                 # first time only
npm start
```

Press **a** for Android or **i** for iOS, or scan the QR code with Expo Go. Sign in as `tenant1`.

**Shortcut for the Android emulator:** `npm run dev` clears Expo's cache and opens the app on the emulator using port 8083. Use it after changing `mobile/.env`.

**Which server does the app use?** It's set by `EXPO_PUBLIC_API_URL` in `mobile/.env`.

| Where the app runs | `EXPO_PUBLIC_API_URL` |
|---|---|
| Android emulator, local Docker API (default) | `http://10.0.2.2:8001/api/` |
| iOS simulator, local Docker API | `http://127.0.0.1:8001/api/` |
| Real phone | An `https://` address ending in `/api/`, such as the hosted demo |

- Plain `http://` is accepted only in development builds and only for this computer (`10.0.2.2` is how the Android emulator reaches your Mac). Everything else must use `https://`.
- If you started Docker with `DESK_PORT=8002`, use port 8002 here too.
- After changing it, restart with `npx expo start --clear`.
- Don't put secrets in this file. Everything in it is built into the app.

---

## Try it out

1. **Mobile:** sign in as `tenant1` and submit "Leaking tap". It shows **Open**.
2. **Portal:** sign in as `manager1`, click **Refresh**, open the request and assign **Amit (Plumber)**.
3. **Portal:** click **Start work**, then **Mark resolved**.
4. **Mobile:** pull down to refresh. The request shows **Resolved**.
5. **Privacy check:** sign in as `tenant2`. You can't see `tenant1`'s request.

---

## Optional features

### AI suggestions (Gemini)

Managers can click **Suggest with AI** to fill in the category and priority.

1. Get a free API key from [Google AI Studio](https://aistudio.google.com/apikey).
2. Add both lines to the root `.env`, then restart Docker (`docker compose up -d --no-build --wait`). When running the code directly, export them before starting the API.
   ```sh
   GEMINI_API_KEY=your-key
   GEMINI_URL=https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent
   ```
   To use another Gemini model, change the model name in `GEMINI_URL`. The AI stays off unless both are set.
3. Only maintenance keywords, such as "leak" or "AC", are sent to Gemini, never the full complaint.
4. If there's no key, or the AI fails, managers choose the values by hand.

### Accounts and passwords

- **Sign up:** create an account in the mobile app. New accounts are always tenants.
- **Change password:** use Profile in the app. This signs you out on all devices.
- **Forgotten password:** there's no email reset. A manager can be given a new password with `python manager.py reset`. For a tenant, create a new account.

### Photos

- Requests can include a JPEG or PNG up to 3 MB.
- The worker shrinks the photo and removes hidden data such as location.
- Only the tenant who sent it and managers can see it.

---

## Deploy to Render (free)

[render.yaml](render.yaml) sets up one free web service and one free PostgreSQL database.

1. Push the code to GitHub. Never commit `.env` files, databases or passwords.
2. In Render, choose **New → Blueprint**, select this repository and the `main` branch, and check that both plans are **Free**.
3. When the app is live, open your Render URL: the portal is at `/` and the API docs at `/docs`.
4. Find the demo passwords in Render under the web service's **Environment** settings: `TENANT1_PASSWORD` and `MANAGER1_PASSWORD`.
5. Point the mobile app at it: set `EXPO_PUBLIC_API_URL=https://<your-app>.onrender.com/api/` in `mobile/.env`.

**Limits of the free plan:**
- There's no background worker, so photos are processed straight away and email features are turned off (`DESK_WEB_ONLY=1`).
- The app sleeps when idle, so open it a minute before a demo.
- The free database expires after 30 days.

---

## Test the API in Swagger

Open http://127.0.0.1:8001/docs (or https://building-desk.onrender.com/docs for the live demo). For each route, click **Try it out**, then **Execute**.

1. **Log in:** `POST /api/auth/login/` as `tenant1`. Copy the `access` token, click **Authorize** and paste it.
2. **Create a request:** `POST /api/tickets/` with:
   - Header `Idempotency-Key`: `550e8400-e29b-41d4-a716-446655440000`
   - Body: `{"title":"Broken AC","location":"Flat 302","description":"No cooling"}`

   You get **201**. Send it again unchanged and you get **200** with the same ticket, with no duplicate.
3. **Log in as `manager1`** and authorize with that token. `GET /api/staff/` lists the technicians.
4. **Move the request forward** with `PATCH /api/tickets/{id}/`, sending these three times in order:
   - `{"assigned_to": 3}` (use a real technician ID)
   - `{"status": "in_progress"}`
   - `{"status": "done"}`
5. **Refresh or log out:** `POST /api/auth/refresh/` or `POST /api/auth/logout/` with `{"refresh": "YOUR_REFRESH_TOKEN"}`.

Access tokens last 10 minutes. Refresh tokens last 1 day.

---

## Run the tests

The API tests use a separate database called `desk_test`, and every test is undone afterwards. Create it once:

```sh
docker compose exec db createdb -U desk desk_test
```

Then:

```sh
cd backend && set -a && source ../.env && source .env.example && set +a && source .venv/bin/activate && python -m pytest -q   # API tests
cd web && npm run build                                           # portal type check
cd mobile && npm run check && npm run lint                        # mobile type check and lint
```

Run each line from the `building-desk` folder.

**After a `git pull`:**
- With Docker, repeat step 3.
- When running the code directly, run `uv pip install -r requirements.txt` and `alembic upgrade head` in `backend`, and `npm ci` in `web` and `mobile`.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| `Set PGPASSWORD in the project root .env file` | Do Docker step 2 first. |
| Port 8001 already in use | Use `DESK_PORT=8002` (Docker) or another `--port` (running the code directly). |
| `No database configured` | Run Step 2 of [Run the code directly](#run-the-code-directly) in that terminal. |
| Lost the demo passwords | Managers: `python manager.py reset`. Or, with Docker: `docker compose down -v` deletes all data, then repeat steps 3 and 4. |
| Portal login fails | Make sure the API is running: http://127.0.0.1:8001/health |
| "The API URL must start with https://" | Fix `EXPO_PUBLIC_API_URL` in `mobile/.env`, then run `npx expo start --clear`. |
| Photo stuck on "pending" | Start the worker. To queue missed photos again, run `python -m tasks` in `backend`. |
| Signed out after the API restarts | Normal in local development. Set `JWT_SECRET` to keep sessions. |

---

## How the code works

A request such as `GET /api/tickets/` goes through these files:

1. [main.py](backend/main.py) starts the app and connects the routes.
2. [auth.py](backend/auth.py) checks the login token and the user's role.
3. [database.py](backend/database.py) opens a database session for the request and closes it afterwards.
4. [tickets.py](backend/tickets.py) runs the logic. Tenants see only their own requests; managers see all of them.
5. [schemas.py](backend/schemas.py) checks the incoming data and controls what is sent back.
6. [models.py](backend/models.py) defines the tables: users, tickets and refresh tokens.

Other backend files:
- [tasks.py](backend/tasks.py) holds the background jobs.
- [photos.py](backend/photos.py) checks and compresses photos.
- [cache.py](backend/cache.py) holds the Redis cache.
- [suggestions.py](backend/suggestions.py) calls the AI.

**Error codes:**

| Code | Meaning |
|---|---|
| 401 | Not logged in |
| 403 | Wrong role |
| 404 | Not found, or not yours |
| 409 | Conflict |
| 422 | Invalid data |

---

*AI coding tools used: Codex and Claude Code, for the API, mobile app, portal, tests and documentation.*
