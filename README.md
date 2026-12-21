# Resonate

Resonate is a dating-app prototype built around music compatibility and one mutual match at a time. The current prototype supports phone sign-in, profile setup, photo uploads, face verification, and music onboarding through Your Sound.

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
