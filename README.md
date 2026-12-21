# Resonate

Resonate is a dating-app prototype built around music compatibility and one mutual match at a time. This first phase provides a runnable web preview, a versioned API health route, shared contracts, and a local infrastructure definition.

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

The Compose stack also provides Postgres, Redis, and MinIO. The API has no database or storage dependency in this phase.

## Checks

```sh
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test
pnpm build
```

See [assumptions and phase decisions](docs/ASSUMPTIONS.md).
