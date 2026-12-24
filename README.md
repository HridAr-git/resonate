# Resonate

Resonate is a dating-app prototype built around music compatibility and one mutual match at a time. The current prototype supports phone sign-in, profile setup, photo uploads, face verification, and music onboarding through Your Sound.

[Quick start](#quick-start-in-plain-language) · [Troubleshooting](#troubleshooting) · [Pixel world](docs/PIXEL_WORLD.md) · [Asset credits](docs/PIXEL_ASSETS.md)

![Resonate landing page with record-shop artwork, a music preview, and a pixel skyline](tests/pixel/world.e2e.ts-snapshots/01-landing-desktop-1280-win32.png)

The monorepo includes a Next.js web app in `apps/web`, a Fastify API backed by PostgreSQL in `apps/api`, and shared validation schemas in `packages/shared`. Today and Chat are interactive previews with fictional data. GitHub Actions runs build, test, browser, asset, and secret checks. The [latest local Lighthouse results](docs/PIXEL_WORLD.md#verification) include the remaining performance gaps.

## Quick start in plain language

Run the commands from the project folder, where you can see this README. Start with the option that fits what you want to try.

### 1. Try the homepage

1. Install Node.js **24**. Open a new terminal and check that Node and pnpm work. This project uses pnpm **11.25.0**. [Node.js downloads](https://nodejs.org/en/download) · [pnpm installation guide](https://pnpm.io/installation)
2. If `pnpm` is missing, install the project’s version with `npm install --global pnpm@11.25.0`. Then check the versions, install the dependencies, and start the app.

   ```sh
   node --version
   pnpm --version
   pnpm install --frozen-lockfile
   pnpm dev
   ```

3. Keep that terminal open. Visit the [homepage](http://localhost:3000) to try the design and play **Sunset Circuit**. To send a sign-in code, set up the database in the next step.

### 2. Turn on sign-in and finish setup

If this Windows workspace already has the local database from a previous session, use [Restart the existing Windows demo](#restart-the-existing-windows-demo). For a fresh setup, follow these steps.

1. Install and start Docker Desktop, or use a PostgreSQL 16 server you already have. You only need PostgreSQL for the keyless onboarding demo. [Docker Desktop setup](https://docs.docker.com/desktop/) · [PostgreSQL downloads](https://www.postgresql.org/download/)
2. Create a file called `.env` in the project folder by copying [the example file](.env.example). If you already have `.env`, open it and edit the relevant lines so you keep your existing settings.

   **Windows PowerShell**

   ```powershell
   if (-not (Test-Path -LiteralPath '.env')) {
     Copy-Item -LiteralPath '.env.example' -Destination '.env'
   }
   ```

   **macOS or Linux**

   ```sh
   if [ ! -f .env ]; then cp .env.example .env; fi
   ```

3. For Docker, fill in the following values in `.env`. Replace both password placeholders with different local passwords. Docker Compose checks both password settings when it reads the project file. Use at least eight characters for MinIO. In the connection URL, use the same PostgreSQL password and URL-encode any special characters in it. If you already have PostgreSQL, use your own connection URL and skip the Docker command below.

   ```dotenv
   APP_ORIGIN=http://localhost:3000
   API_PORT=3001
   DEV_BIND_HOST=127.0.0.1
   POSTGRES_PASSWORD=REPLACE_WITH_YOUR_POSTGRES_PASSWORD
   DATABASE_URL=postgresql://resonate:REPLACE_WITH_YOUR_POSTGRES_PASSWORD@127.0.0.1:5432/resonate
   MINIO_ROOT_PASSWORD=REPLACE_WITH_A_DIFFERENT_LOCAL_PASSWORD
   ```

4. If using Docker, start the database and wait for it to report healthy.

   ```sh
   docker compose up -d postgres
   docker compose ps postgres
   ```

5. If `pnpm dev` is already running, stop it with **Ctrl+C**. The first command below creates or updates the app’s database tables. After it succeeds, leave the second command running.

   ```sh
   pnpm --filter @resonate/api db:deploy
   pnpm dev
   ```

6. Open [sign in](http://localhost:3000/join), choose your country code, enter a number for the demo, and click **Send code**.
7. Get the six-digit code using the instructions below, enter it in the browser, and click **Verify code**.
8. Fill in your profile, upload at least three JPEG, PNG, or WebP photos, and answer three different prompts. On the face-check screen, you can choose **Simulate without a camera**. Finish by choosing **Use sample taste profile** in [Your Sound](http://localhost:3000/sound). You can see the completed details and music prompts on [Profile](http://localhost:3000/profile).

### Where to get the one-time code

1. With `pnpm dev` running, look in the **same terminal** after clicking **Send code**. Find the newest line containing `[demo SMS …]`. The six digits at the end are the code. The demo writes it locally, so check the terminal rather than your phone’s messages.
2. If the API was started in the background on this Windows workspace, look in `.local/browser-runner/api-demo.log`. When the preview was started with the older terminal capture, its output went to `.local/browser-runner/dev.log`. Check the newest line from the current run.
3. Each code lasts five minutes. For a new code, wait until the resend timer reaches zero and click **Resend code**. After resending, use the newest code from the same browser session.

Run this in a second PowerShell window to watch the background API log as new lines arrive. Press **Ctrl+C** to stop watching.

```powershell
Get-Content -LiteralPath '.local/browser-runner/api-demo.log' -Tail 10 -Wait
```

### Quick fixes

| What you see                                               | What to do                                                                                                                                                                                                             |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The browser cannot connect                                 | Keep `pnpm dev` running and reopen [localhost:3000](http://localhost:3000). Look at the terminal for startup errors.                                                                                                   |
| **Sign-in is temporarily unavailable**                     | Check [the app’s API health link](http://localhost:3000/api/v1/health). If it fails, check the API terminal and the port instructions in [Troubleshooting](#troubleshooting).                                          |
| **Send code** returns **500** or **Internal server error** | Check that PostgreSQL is running and that `DATABASE_URL` points to it. Start the existing database, apply the migrations if needed, and retry. A working homepage alone does not confirm that PostgreSQL is reachable. |
| The code screen opens but nothing new appears in the log   | Open the current API terminal or the current background log. Let the resend timer finish, then request one code. Rapid requests can return the same accepted response without issuing another code.                    |
| **Origin is not allowed**                                  | Open the exact address in `APP_ORIGIN`. For typical local use, that is `http://localhost:3000`. Restart the app after changing `.env`.                                                                                 |
| The camera is unavailable                                  | In the local demo, choose **Simulate without a camera** on the face-check screen.                                                                                                                                      |

## Technical guide

The original setup and provider reference follows. Extended commands, architecture links, and recovery steps are in [Technical reference](#technical-reference).

## Run the preview

Use Node.js 24 and pnpm 11.25.0. No environment file, Docker installation, vendor accounts, or API keys are required for this preview.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open [localhost:3000](http://localhost:3000) for the web preview or [localhost:3000/api/v1/health](http://localhost:3000/api/v1/health) for the same-origin health check. The API also listens directly on port 3001. Set `APP_NAME` in a root `.env` file to change the product name.

## Optional local infrastructure

With Docker Compose installed, copy `.env.example` to `.env` and set unique local values for `POSTGRES_PASSWORD` and `MINIO_ROOT_PASSWORD` (at least eight characters for MinIO). Then start the infrastructure and the host processes.

```sh
docker compose up -d
pnpm dev
```

Caddy serves [localhost:8443](https://localhost:8443) using its local CA. If your browser does not already trust it, export the certificate for this development origin from the `caddy` container at `/data/caddy/pki/authorities/local/root.crt`. The example environment binds web and API development listeners to all interfaces so Docker can reach them. Use the direct preview without `DEV_BIND_HOST` for loopback-only development.

```mermaid
flowchart LR
    Browser --> Caddy
    Caddy -->|Page and assets| Web[Next.js]
    Caddy -->|/api/v1| API[NestJS and Fastify]
    Web -. Development API fallback .-> API
    Shared[Shared Zod schemas] --> Web
    Shared --> API
```

The public preview and health check run without a database. Set `DATABASE_URL` for phone sign-in and the rest of setup. A local Compose URL uses the format `postgresql://resonate:YOUR_LOCAL_PASSWORD@127.0.0.1:5432/resonate` with the password URL-encoded if necessary. Use a separate `MIGRATION_DATABASE_URL` for the migration role when available.

```sh
pnpm --filter @resonate/api db:deploy
pnpm dev
```

On the landing page choose **Get started**. Copy the code from the API terminal, complete profile setup with three JPEG, PNG, or WebP photos, and run the demo face check. Under Music sources, choose **Use sample taste profile**. Your Sound shows the imported taste and controls for hiding artists and playlists or disconnecting a source. Three distinct prompts are required. You can attach an imported song to a prompt after music setup.

For the Compose proxy, use `APP_ORIGIN=https://localhost:8443`. For direct development with a local database, use `APP_ORIGIN=http://localhost:3000` and open the app through that hostname. Use the same origin throughout the sign-in flow. The development API generates local encryption and lookup keys in the ignored `.local` directory when explicit keys are absent.

### Live providers

- **Phone.** Configure a Twilio Verify service with custom codes enabled and supply the Twilio variables in `.env.example`. Create a Turnstile widget for the configured origin and supply its site and secret keys.
- **Private photos and face.** Give the backend access to a private S3-compatible bucket and the documented Rekognition operations. Set `AWS_FACE_STREAM_ROLE` to a dedicated role that permits only `rekognition:StartFaceLivenessSession`. Configure backend STS trust and `AWS_REGION`. See the provider deployment caveats in the assumptions.
- **Music.** Set `LASTFM_API_KEY` when you have API access suitable for this use. Spotify and YouTube stay disabled for compatibility use until you have appropriate provider approval. Register the exact `APP_ORIGIN` callback ending in `/api/v1/music/SPOTIFY/callback` or `/api/v1/music/YOUTUBE/callback` for an approved integration. Apple Music uses sample data in development.
- **Sync.** Set `REDIS_URL` to enable the BullMQ worker and scheduled syncs. Sample imports run inline so they can run without Redis. Connect your own test accounts only once vendor permissions are in place.

## Checks

```sh
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test
pnpm build
```

For the PostgreSQL integration tests, migrate a **dedicated test database** and pass its URL as `TEST_DATABASE_URL` when running `pnpm test`. The integration tests create and delete fixture accounts there.

See [assumptions and phase decisions](docs/ASSUMPTIONS.md).

## Technical reference

### Local links and services

| Link or address                                           | Purpose                                                                                                  |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| [Homepage](http://localhost:3000)                         | Public preview and instrumental player                                                                   |
| [Sign in](http://localhost:3000/join)                     | Phone verification and onboarding                                                                        |
| [Demo face check](http://localhost:3000/join/face)        | Available after the profile step                                                                         |
| [Your Sound](http://localhost:3000/sound)                 | Music sources, sample taste, hidden items, and prompt songs                                              |
| [Profile](http://localhost:3000/profile)                  | Signed-in profile overview and music prompts                                                             |
| [API liveness](http://localhost:3000/api/v1/health)       | Tests Next.js to API routing. It does not open a database connection.                                    |
| [Auth options](http://localhost:3000/api/v1/auth/options) | Tests the public sign-in configuration endpoint. The development response has a null Turnstile site key. |
| [Caddy HTTPS preview](https://localhost:8443)             | Optional HTTPS origin for the Docker setup                                                               |
| `127.0.0.1:3001`                                          | Default direct Fastify port. This Windows workspace uses **3101** after a port collision.                |
| `127.0.0.1:5432`                                          | Compose PostgreSQL. This Windows workspace uses **55431** for its existing local cluster.                |
| `127.0.0.1:6379` and `127.0.0.1:9000`                     | Optional Redis and MinIO ports in Compose                                                                |

The web app is in [`apps/web`](apps/web), the API is in [`apps/api`](apps/api), and validation contracts are in [`packages/shared`](packages/shared). See [Prisma migrations](apps/api/prisma/migrations), [Docker Compose](docker-compose.yml), [Caddy configuration](infra/Caddyfile), [CI checks](.github/workflows/ci.yml), and [implementation assumptions](docs/ASSUMPTIONS.md). The homepage artwork and original demo audio are in [`apps/web/public/art`](apps/web/public/art).

### Environment and request flow

| Setting                  | What it controls                                                                                                                                                                              |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `APP_ORIGIN`             | Exact browser origin used by the API for write requests. Include the scheme and port, without a trailing slash. Direct use is `http://localhost:3000`. Caddy use is `https://localhost:8443`. |
| `API_PORT`               | Fastify listener and the destination of the Next.js `/api` rewrite. Set it in the root `.env` so both processes use the same value.                                                           |
| `DEV_BIND_HOST`          | Use `127.0.0.1` for direct local development. The Caddy container needs the host app reachable, so the Compose example uses `0.0.0.0`.                                                        |
| `DATABASE_URL`           | PostgreSQL connection used by the running API.                                                                                                                                                |
| `MIGRATION_DATABASE_URL` | Optional CLI migration connection. Prisma uses it ahead of `DATABASE_URL` when it is set.                                                                                                     |
| `TEST_DATABASE_URL`      | Dedicated database for Vitest integration tests. When it is unset, PostgreSQL integration tests skip.                                                                                         |
| `REDIS_URL`              | Optional Redis connection for the BullMQ music worker. Sample imports can run without it.                                                                                                     |

Next.js serves the interface and forwards `/api/v1` to NestJS/Fastify. Caddy can serve both behind one HTTPS origin. PostgreSQL stores OTP challenges, sessions, profiles, face-check verdicts, and taste profiles. Local photo uploads and generated development keys are under the ignored `.local` directory. Keep your local data and configuration in place when restarting. [Environment template](.env.example) · [API bootstrap](apps/api/src/app.ts) · [Prisma configuration](apps/api/prisma.config.ts)

- **Sign-in.** `POST /api/v1/auth/otp/request` accepts a normalized phone, creates a device-bound challenge when allowed, and hands the code to the development console provider. The database stores a keyed verifier. `POST /api/v1/auth/otp/verify` consumes the code and issues a session cookie. `GET /api/v1/auth/session` returns the current onboarding stage. The UI uses that stage to resume setup. [Authentication routes](apps/api/src/auth.ts) · [SMS providers](apps/api/src/sms.ts)
- **Onboarding.** Profile and photo routes live under `/api/v1/onboarding`. Photos are validated and re-encoded by Sharp. Demo face verification advances the user to music setup after profile completion. [Profile routes](apps/api/src/profile.ts) · [Face routes](apps/api/src/face.ts)
- **Music.** `GET /api/v1/music/providers` lists available connections and `GET /api/v1/music/taste` returns the signed-in listener’s sample or imported taste. The approved OAuth adapters, demo provider, and BullMQ worker are separate from the UI. [Music routes](apps/api/src/music/controller.ts) · [Music adapters and workers](apps/api/src/music)

### Command reference

Run from the repository root.

| Command                                                  | When to use it                                                                                              |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `pnpm install --frozen-lockfile`                         | Install the dependency versions recorded by the project.                                                    |
| `pnpm dev`                                               | Start the web and API development processes together.                                                       |
| `pnpm --filter @resonate/api db:generate`                | Regenerate the Prisma client after a schema change. The API build and development startup also generate it. |
| `pnpm --filter @resonate/api db:deploy`                  | Apply checked-in migrations to the configured database.                                                     |
| `pnpm --filter @resonate/api exec prisma migrate status` | Inspect the applied and pending migrations.                                                                 |
| `pnpm lint`                                              | Check the source with ESLint.                                                                               |
| `pnpm format:check`                                      | Check formatting without editing files.                                                                     |
| `pnpm format`                                            | Apply Prettier formatting across the workspace.                                                             |
| `pnpm typecheck`                                         | Run the TypeScript checks.                                                                                  |
| `pnpm test`                                              | Build shared contracts, generate the Prisma client, and run Vitest.                                         |
| `pnpm build`                                             | Build the web and API packages. Set the target environment values before building a production preview.     |
| `pnpm audit --audit-level high`                          | Run the dependency advisory check used by CI.                                                               |
| `docker compose config --quiet`                          | Validate the Compose settings after filling in `.env`.                                                      |
| `docker compose ps`                                      | See which local containers are running and healthy.                                                         |
| `docker compose logs --tail 50 postgres`                 | Inspect recent database startup errors.                                                                     |
| `docker compose stop`                                    | Stop the Compose services and retain their data.                                                            |

### Run the database-backed tests

Use a separate database. With the Compose PostgreSQL service running, create `resonate_test` once.

```sh
docker compose exec postgres createdb -U resonate resonate_test
```

Open a temporary Windows PowerShell window and set the connection URL with your own encoded password. Close that window after the test run to discard the variable overrides.

```powershell
$env:TEST_DATABASE_URL = 'postgresql://resonate:REPLACE_WITH_YOUR_POSTGRES_PASSWORD@127.0.0.1:5432/resonate_test'
$env:MIGRATION_DATABASE_URL = $env:TEST_DATABASE_URL
pnpm --filter @resonate/api db:deploy
pnpm test
```

For macOS or Linux, use these commands.

```sh
TEST_DATABASE_URL='postgresql://resonate:REPLACE_WITH_YOUR_POSTGRES_PASSWORD@127.0.0.1:5432/resonate_test'
MIGRATION_DATABASE_URL="$TEST_DATABASE_URL" pnpm --filter @resonate/api db:deploy
TEST_DATABASE_URL="$TEST_DATABASE_URL" pnpm test
```

### Restart the existing Windows demo

Use these steps only on the Windows workspace that already has the portable PostgreSQL folder and its original `.env`. These files are local and ignored by Git. For a fresh clone, follow the Docker or PostgreSQL setup above. The existing demo uses `resonate_demo` on PostgreSQL port **55431**, the API on **3101**, and the web app on **3000**.

1. Check which services are listening.

   ```powershell
   Set-Location -LiteralPath "$env:USERPROFILE\Desktop\Coding\Vibe"
   Get-NetTCPConnection -State Listen -LocalPort 3000,3101,55431 -ErrorAction SilentlyContinue |
     Select-Object LocalAddress, LocalPort, OwningProcess
   ```

2. If **55431** is absent, start the existing database with its native launcher. This uses the existing data folder. Wait for `server started` before proceeding.

   ```powershell
   $pgCtl = (Resolve-Path -LiteralPath '.local/pg-runner/node_modules/@embedded-postgres/windows-x64/native/bin/pg_ctl.exe').Path
   $pgData = (Resolve-Path -LiteralPath '.local/test-pg16').Path
   $pgLog = Join-Path (Resolve-Path -LiteralPath '.local').Path 'postgres-demo.log'
   & $pgCtl -D $pgData -l $pgLog -o '-p 55431 -h 127.0.0.1' -w -t 25 start
   ```

3. Verify or apply the existing demo’s migrations. If the web and API are stopped, start them together with the second command and keep that terminal open. If they are already running, check the health and auth-options links and retry sign-in.

   ```powershell
   pnpm --filter @resonate/api db:deploy
   pnpm dev
   ```

Use the current API terminal for codes. If the preview is running with file capture, use the [code log instructions](#where-to-get-the-one-time-code). The database startup log at `.local/postgres-demo.log` is separate from the OTP log.

### Troubleshooting

**Check the API and database separately.** In PowerShell, `curl.exe` makes the HTTP status visible. On macOS or Linux use `curl` with the same arguments.

```powershell
curl.exe -i http://localhost:3000/api/v1/health
curl.exe -i http://localhost:3000/api/v1/auth/options
curl.exe -i http://127.0.0.1:3101/api/v1/health
```

Use **3001** for the last command if you kept the default API port. For a Compose database, check readiness and the recent startup log.

```sh
docker compose exec postgres pg_isready -U resonate -d resonate
docker compose logs --tail 50 postgres
```

If both HTTP probes work but the OTP request returns 500, check the database listener and the database credentials in `.env` first. Then run `pnpm --filter @resonate/api exec prisma migrate status`. If migrations are pending, apply them with `pnpm --filter @resonate/api db:deploy`.

**Resolve port conflicts.** The web development server explicitly uses port **3000** by default, so a second instance should fail to start if it is occupied. Stop the extra instance with **Ctrl+C** in its terminal. If the default API port **3001** is occupied, pick a free API port such as **3101** and change just `API_PORT` in the root `.env`. Restart the web and API so the rewrite reloads the destination. Recreate the Caddy container with `docker compose up -d caddy` if you use Caddy and change the API port. Caddy expects the web listener on **3000**.

**Use one browser address throughout sign-in.** The browser supplies the origin on write requests. `localhost` and `127.0.0.1` are different hosts for this check. Keep the same scheme, hostname, port, and browser session when requesting and verifying an OTP.

**Use HTTPS through Caddy when you need that setup.** Set `APP_ORIGIN=https://localhost:8443` and `DEV_BIND_HOST=0.0.0.0` in `.env`, then start Compose and the host app. If the browser needs the local CA certificate, export it into the ignored directory after Caddy starts.

```powershell
New-Item -ItemType Directory -Force -Path '.local' | Out-Null
docker compose cp caddy:/data/caddy/pki/authorities/local/root.crt .local/resonate-local-ca.crt
```

Trust that local CA through the appropriate browser or operating-system certificate settings for your development environment. Restart the browser if required, then open [localhost:8443](https://localhost:8443).

### Updating this guide

When a setup step, command, environment key, route, or log location changes, update the plain-language instructions and their technical reference together. Keep verified fixes in Troubleshooting so the next person can recover without resetting their data.

## Pixel world

After starting the web app, open the [pixel gallery](http://localhost:3000/dev/pixel-gallery) to meet the characters and see their animations. Use **Profile → Settings → Pixel animations** to choose Full, Reduced, or Off. [Today](http://localhost:3000/today) and [Chat](http://localhost:3000/chat) are interactive demos with fictional profiles. If you're signing in to the app itself, follow [Where to get the one-time code](#where-to-get-the-one-time-code).

### Pixel development and checks

Run these from the repository root after `pnpm install`.

```sh
pnpm pixel:generate
pnpm pixel:check
pnpm pixel:test
pnpm exec playwright install chromium
pnpm pixel:e2e
```

Playwright starts a separate server on port 3200 and writes screenshots to `test-results/pixel`. If you already have Chromium or Chrome, you can point `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to its executable. For the route placements, motion settings, and test details, see the [pixel world guide](docs/PIXEL_WORLD.md). For updating art and its credits, see the [pixel asset guide](docs/PIXEL_ASSETS.md).

On Windows, compare the saved screenshots against a built copy of the site with these PowerShell commands.

```powershell
pnpm --filter @resonate/web build
$env:PIXEL_PRODUCTION = '1'
$env:PIXEL_VISUAL_BASELINES = '1'
pnpm pixel:e2e
Remove-Item Env:PIXEL_PRODUCTION
Remove-Item Env:PIXEL_VISUAL_BASELINES
```
