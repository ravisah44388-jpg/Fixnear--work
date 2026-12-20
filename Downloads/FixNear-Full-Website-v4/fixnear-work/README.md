# FixNear — Local Services Marketplace

A working full-stack marketplace MVP for customers to discover local professionals, providers to publish services and manage requests, and administrators to manage the marketplace.

## Stack
- Frontend: React 18, TypeScript, Vite, responsive custom CSS
- API: FastAPI, Pydantic, SQLAlchemy
- Database: PostgreSQL 16 + PostGIS (Docker); SQLite is supported for local API-only development
- Authentication: JWT bearer tokens and Argon2 password hashing

## Run with Docker (recommended)
1. Install and start Docker Desktop.
2. Extract this ZIP.
3. Open a terminal in the `fixnear-work` folder (the folder containing `docker-compose.yml`).
4. Copy `.env.example` to `.env` (PowerShell: `Copy-Item .env.example .env`).
5. Start everything:

   ```powershell
   docker compose up --build -d
   ```

6. Open:
   - Website: http://localhost:5173
   - API root: http://localhost:8000
   - API health + database check: http://localhost:8000/api/v1/health
   - Interactive API docs: http://localhost:8000/docs

The frontend's Vite proxy is configured to reach the API service over the Docker network. This is important: `localhost` inside the frontend container is not the API container.

## Demo accounts
These accounts are created automatically on first startup:

| Role | Email | Password |
|---|---|---|
| Admin | `admin@fixnear.com` | `Admin123!ChangeMe` |
| Provider | `demo.provider1@example.com` | `Provider123!` |
| Provider | `demo.provider2@example.com` | `Provider123!` |
| Provider | `demo.provider3@example.com` | `Provider123!` |

You can register new customer or provider accounts through the website. Public registration cannot create administrator accounts. The admin account is seeded by the backend.

**Change the demo admin password and `SECRET_KEY` before exposing this application to the internet.** Demo credentials are for local development only.

## Features
- Customer/provider registration and login
- Secure password hashing and signed expiring JWTs
- Browse services, search by keyword, category and location
- Provider service publishing
- Customer booking requests
- Provider confirmation/completion and customer cancellation
- Review submission after a completed booking
- Admin dashboard: marketplace metrics, user enable/disable, listing visibility and booking management
- Database health endpoint and interactive OpenAPI docs

## Useful commands

```powershell
# Start/rebuild containers
docker compose up --build -d

# Follow logs
docker compose logs -f api web db

# Stop containers (keeps database data)
docker compose down

# Stop and DELETE the local database volume (destructive; demo data will be recreated)
docker compose down -v
```

If upgrading from the earlier FixNear ZIP, the API adds the new `users.active` column automatically. If you encounter a stale/corrupt local demo database and do not need its data, `docker compose down -v` resets it.

## API endpoints
- `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `GET /api/v1/auth/me`
- `GET /api/v1/services`, `GET /api/v1/services/{id}`, `POST /api/v1/services`, `PATCH /api/v1/services/{id}`
- `POST /api/v1/bookings`, `GET /api/v1/bookings`, `PATCH /api/v1/bookings/{id}`
- `POST /api/v1/reviews`, `GET /api/v1/services/{id}/reviews`
- Admin: `GET /api/v1/admin/overview`, `/users`, `/services`, `/bookings`; `PATCH /api/v1/admin/users/{id}`

## Testing
Backend tests are in `backend/tests`. From the project folder:

```powershell
cd backend
python -m pip install -r requirements.txt
python -m pip install pytest httpx
pytest -q
```

Frontend checks:

```powershell
cd frontend
npm ci
npm run build
npm test
```

## Scope and production notes
This is a functional MVP intended for local demonstration and further development. It does not process real payments, send email/SMS verification, provide identity/background checks, or include production-grade abuse monitoring. Before production deployment, configure a strong secret, HTTPS, backups, rate limiting, migrations, logging/monitoring, email verification, and operational security review.
