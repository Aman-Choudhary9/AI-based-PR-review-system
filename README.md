# CodeReview AI

Review public GitHub pull requests in a private workspace. Track quality scores, inspect security and reliability findings, and compare recent runs. The included sample works without GitHub credentials or a paid model.

## Quick start

Use Node.js 24.11+ and Docker with Compose v2. From the repository root, create a local configuration once. The command refuses to overwrite an existing file.

```sh
node -e "require('fs').writeFileSync('.env','JWT_SECRET='+require('crypto').randomBytes(48).toString('hex')+'\\n',{flag:'wx',mode:0o600})"
npm ci
docker compose up -d mongo redis
```

Run each process in a separate terminal.

| Command | Role |
|---|---|
| `npm start` | Express API on port 3000 |
| `npm run worker` | BullMQ consumer with three concurrent reviews |
| `npm run dev` | Vite on http://localhost:5173 with an API proxy |

Open the Vite app, create an account with a password of at least ten characters, then choose **Run sample**. The sample should score **66** with three findings. For a real public PR, add an `owner/repository`, select it, enter its PR number and choose **Review PR**. Opening the webhook settings reveals a sensitive signing secret. Removing a repository disables that hook and keeps history.

## Architecture

```mermaid
flowchart LR
  UI[React + Tailwind] -->|JWT cookie| API[Express]
  GH[GitHub] -->|Signed webhook| API
  API -->|OAuth + repository metadata| GH
  API --> DB[(MongoDB)]
  API --> R[(Redis cache + BullMQ)]
  R --> W[Node worker]
  W -->|Public PR patches| GH
  W --> A{Review engine}
  A --> M[Local checks]
  A --> O[OpenAI structured output]
  W --> DB
```

```mermaid
sequenceDiagram
  participant User
  participant API
  participant Queue
  participant Worker
  participant MongoDB
  User->>API: Submit PR
  API->>MongoDB: Create queued review
  API->>Queue: Enqueue review ID
  API-->>User: 202 Accepted
  Queue->>Worker: Process review
  Worker->>MongoDB: Mark running
  Worker->>Worker: Read diff and analyze
  Worker->>MongoDB: Save complete or failed result
  User->>API: Refresh dashboard every five seconds
  API-->>User: Latest 100 reviews for this account
```

Unique indexes protect email, GitHub identity and repository ownership pairs. History uses an owner and creation time index. The dashboard averages completed scores and counts high-severity findings in its latest 100 runs. Each score starts at 100 and loses 20, 10 or 4 points per high, medium or low finding, with a floor of zero. Treat findings as review aids. A perfect score cannot establish safety.

## Configuration and boundaries

See [.env.example](.env.example). Restart affected processes after changes.

- Set `APP_URL` to the exact browser origin without a trailing slash. HTTPS enables secure cookies. A random `JWT_SECRET` of at least 32 characters signs sessions and derives per-repository hook keys. Rotation invalidates both.
- Leave `EMBED_ORIGIN` empty for normal deployments. For an embedded HTTPS preview only, set it to the exact trusted parent origin and use the HTTPS preview origin for `APP_URL`. The preview uses secure, partitioned session cookies. Sign in separately in a standalone browser if the panel blocks cookies.
- For GitHub sign-in and account linking, register a GitHub OAuth app with callback `APP_URL/api/auth/github/callback`. Set `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`. Sign in locally before linking an existing account. OAuth reads identity only. Tokens are discarded. Public REST requests use GitHub's unauthenticated quota and a 30-second Redis cache.
- For automatic reviews, configure a GitHub repository webhook with the displayed URL and secret, JSON content type and pull request events. GitHub needs a reachable HTTPS endpoint. Open, reopen and synchronize events enqueue reviews. Identical signed bodies are deduplicated for 24 hours. The worker reviews the latest available PR state, which may differ from the triggering commit.
- Default `AI_MODE=mock` scans added lines for three example patterns. Set `AI_MODE=openai`, `OPENAI_API_KEY` and optionally `OPENAI_MODEL` on the worker to send public patches to OpenAI. Use a model supporting structured outputs. The sample always stays local. Review data sharing and spending limits first. The worker considers up to 100 changed files and 48,000 patch characters. GitHub can omit or truncate patches. Binary-only diffs may fail.
- Keep MongoDB and Redis private. Configure `MONGO_URL` and `REDIS_URL` for host processes. Compose uses internal service names. Redis stores jobs, OAuth state, delivery markers and cached GitHub data. Use noeviction for the queue.

## Validation

With the local database services running, execute `npm run lint`, `npm test` and `npm run build`. Tests use a random disposable Mongo database and reserve Redis database 14 on localhost. They cover ownership, authentication, OAuth state, signed webhook replay, queue processing, scoring and the OpenAI adapter using simulated provider responses. The health endpoint checks both data stores. A completed sample checks worker readiness.

## Containers and delivery

For a fully containerized run, stop the host processes, set `APP_URL=http://localhost:3000` in .env and run `docker compose up -d --build`. Open the app on port 3000. Check `docker compose logs api worker` for failures. Stop with `docker compose down` to retain named volumes. In restricted build networks, after npm ci, pass `--build-context npmcache="$(npm config get cache)/_cacache"` to docker build to reuse the verified npm cache.

GitHub Actions runs lint, tests, frontend compilation and image construction on PRs. Main pushes and manual runs also package a downloadable Docker archive. Deployment is manual. Before exposing the service, configure TLS, restrict signup or add spending controls, use authenticated data stores and backups, and configure trusted proxy handling and shared rate limits for your topology. The current per-process IP limiter sees a reverse proxy as one client. The local Compose defaults are for development.

See the [API reference](API.md) for routes and examples.
