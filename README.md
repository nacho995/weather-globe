# Weather Globe

A realistic 3D Earth in the browser (three.js) with live weather and "tech" data layers
(AI research, CS universities, software companies, companies hiring engineers, R&D by country,
data centers, submarine cables), served by a Spring Boot API.

```
browser ──► nginx (web) ──► /api/* ──► Spring Boot (api) ──► Open-Meteo, OpenAlex, Wikidata,
            static files                  cache + snapshots       World Bank, PeeringDB, TeleGeography,
                                                                  Greenhouse / Lever / Ashby job boards
```

- **web/**: Vite + TypeScript + three.js. Real-time day/night terminator from the subsolar point,
  NASA Blue Marble / Black Marble textures, ocean sun glint, atmosphere. Click anywhere for the
  current weather; the "Capas" panel draws the tech layers: light columns (one `InstancedMesh`),
  submarine cables along great circles, and a per-country choropleth painted into a texture.
  The company layers have a side list ("Ver listado"): the most relevant companies by headcount,
  and the easiest to get into, sortable by each criterion; picking one flies the camera there.
- **api/**: Java 21 + Spring Boot 4. Weather proxy with an LRU cache and request coalescing;
  tech layers refreshed in the background and persisted to disk; per-IP rate limiting.

## Run it (Docker)

Requirements: Docker with Compose v2.

```bash
cp .env.example .env          # optional: add OPENALEX_API_KEY
docker compose up -d --build  # first build takes a few minutes
open http://localhost:8080
```

`docker compose ps` should show both services `healthy`. Layers appear within ~30 s of the first start
(they are downloaded in the background) and are kept in the `layer-snapshots` volume afterwards.

## Develop

```bash
# API (port 8080)
cd api && ./mvnw spring-boot:run

# Web (port 5173, proxies /api to 8080)
cd web && npm ci && npm run dev
```

Country borders are committed as `web/public/data/countries.json`; regenerate with
`cd web && node scripts/build-countries.mjs` (pinned Natural Earth commit).

Textures are committed under `web/public/textures`. To regenerate them from NASA's originals:
`cd web && ./scripts/fetch-textures.sh` (needs `ffmpeg`).

## Test

| What | Command |
|---|---|
| API unit + slice tests (48) | `cd api && ./mvnw verify` |
| Web unit tests (Vitest) | `cd web && npm test` |
| Web end-to-end (Playwright, desktop + mobile) | `cd web && npx playwright install chromium && npm run test:e2e` |
| E2E against the running Docker stack | `cd web && E2E_BASE_URL=http://localhost:8080 npx playwright test` |

## CI/CD

`.github/workflows/ci.yml` runs on every push and pull request:

1. **Secret scan**: gitleaks over the whole git history.
2. **Backend**: `./mvnw verify`.
3. **Frontend**: `npm audit`, type check, unit tests, Playwright e2e.
4. **Docker**: build both images, Trivy scan (fails on fixable CRITICAL CVEs), start the stack,
   smoke tests through nginx and the full e2e suite against it.
5. **Publish** (pushes to `main` and `v*.*.*` tags only): images with SBOM and provenance to
   `ghcr.io/<owner>/weather-globe-{api,web}`, tagged `sha-<short>`, `<version>` and `latest`.

Dependabot opens weekly update PRs for Maven, npm, Docker base images and GitHub Actions.

## Deploy and roll back

On the server, pin exact image versions in `.env`:

```bash
API_IMAGE=ghcr.io/<owner>/weather-globe-api:1.4.0
WEB_IMAGE=ghcr.io/<owner>/weather-globe-web:1.4.0
```

```bash
docker compose pull && docker compose up -d --no-build
```

**Rollback (under 5 minutes):** set both variables back to the previous version and run the same
command. Images are immutable and the layer snapshots live in a volume, so nothing else changes.

## Configuration

| Variable | Default | Purpose |
|---|---|---|
| `OPENALEX_API_KEY` | empty | Free key from openalex.org/settings/api; without it OpenAlex shares a tiny daily quota per IP |
| `WEB_PORT` | `8080` | Host port for the web container |
| `API_IMAGE` / `WEB_IMAGE` | local build | Published images to run instead of building |

Secrets go in `.env` (git-ignored) or the server's environment, never in the repository.

## Hardening already in place

- Containers run as non-root, read-only root filesystem, all Linux capabilities dropped,
  memory/CPU limits, log rotation, automatic restart, healthchecks.
- JVM heap sized from the container limit; the process exits on OutOfMemoryError so Docker restarts it.
- The API publishes no port: only nginx can reach it. Actuator lives on a separate internal port.
- nginx: CSP and security headers on every response, rate limit (10 r/s per IP) in front of the
  Java one (60/min per IP), `X-Forwarded-For` overwritten with the real client IP, request bodies
  capped, path parameters (`;`) rejected.
- Third-party data is treated as untrusted: text sanitised, colours and coordinates validated,
  suspiciously small downloads rejected in favour of the previous snapshot.

## Data sources and attribution

| Layer | Source | License |
|---|---|---|
| Weather | Open-Meteo | CC BY 4.0, free for non-commercial use |
| AI research, CS universities | OpenAlex | CC0 |
| Software & tech companies | Wikidata | CC0 (community-edited; figures can be wrong) |
| R&D, researchers, high-tech exports | World Bank | CC BY 4.0 |
| Companies hiring | Public job boards of each company (Greenhouse, Lever, Ashby) | Only counts are kept, no posting text |
| Data centers | PeeringDB | see peeringdb.com terms |
| Submarine cables | TeleGeography Submarine Cable Map | **not verified: check before publishing** |
| Earth textures | NASA Visible Earth (Blue Marble NG, Black Marble 2016) | Public domain |
| Country borders | Natural Earth 1:50m admin-0 countries | Public domain |
| Fonts | Inter, JetBrains Mono (via Fontsource, self-hosted) | SIL OFL 1.1 |

## Companies hiring: how the index works

`api/src/main/resources/hiring-companies.json` is a curated list of tech companies whose public
job board was checked by hand (headquarters from Wikidata where possible). Every refresh downloads
their open postings and counts, per company: engineering roles, junior/graduate roles, roles in
Spain or remote from Europe, and roles mentioning Python, TypeScript/JavaScript, Java or .NET
(`JobClassifier`, keyword rules with unit tests). The **accessibility index** (0-100) is the mean of
the company's percentile rank on junior, Spain/remote, stack and engineering-role counts.

It measures open doors, not how hard the interview is: a company with many junior roles can still
be very selective. A board that fails to download is skipped and the rest are kept.

## Known limitations

- The hiring index depends on how each company labels its postings; "Remote" without a region
  is not counted as reachable from Spain.
- PeeringDB rate-limits anonymous clients: a fresh install may show the data-center layer only
  after the next hourly retry.
- The Trivy gate has only run in CI, not on a developer machine; if it fails, bump the base image
  tag (Dependabot proposes it).
- Docker builds use the classic builder for portability (no BuildKit cache mounts).
