# Backend Server Migration and Fresh Database Plan

Status: implementation prepared locally; no production deployment performed.

## Verification Status

Backend build, lint (one existing warning), 97 unit tests with coverage, and 50 local E2E tests passed. Migration tests cover first setup, repeat runs, a later change preserving records, failed-change rollback, and hidden `fullResponse` reads. The migration-generation CLI reported no schema differences.

Docker image build and fresh Compose dependency ordering passed. Separate Docker HTTP health, repeated-start persistence, and deliberate migration-failure checks remain incomplete after local disk exhaustion interrupted verification. Containers were subsequently stopped by the owner. Complete these checks and CI before deployment; this commit does not establish production readiness.

## Scope

Replace the AWS EC2 backend with Contabo Cloud VPS 4. Keep Vercel, the NestJS modular monolith, PostgreSQL 16, Docker Compose, and existing API contracts. Start with an empty database: no AWS users, profiles, jobs, or analyses are imported. Users must register again, including Google users.

The selected plan is expected to provide 4 shared vCPUs, 8 GB RAM, and 100 GB SSD; confirm checkout specifications and total recurring cost. Keep credentials, actual addresses, domains, account/resource identifiers, and private operational notes outside Git. This plan does not authorize purchases, production changes, or resource deletion.

## Timeline

Allow two working days, followed by at least 48 hours of observation. Estimated hands-on effort is 6-9 hours, excluding provisioning, troubleshooting, and migration implementation/review. Use relative days; a 30-60 minute launch window is an estimate, not guaranteed downtime.

| Phase | When | Estimate | Completion gate |
| --- | --- | --- | --- |
| Inventory and decisions | Day 1 | 0.5 hour | Revision, hostname, access, and recovery agreed |
| VPS preparation | Day 1 | 1.5-2 hours | Docker, SSH, firewall, HTTPS ready |
| Fresh schema and application checks | Day 1-2 | 1.5-2.5 hours | Migrations and new-user flows verified |
| Final preparation | Day 2 | 0.5 hour | CD paused and launch/recovery plan ready |
| Launch | Day 2 | 0.5-1 hour | Routing, authentication, and data checks pass |
| Observation and CD | Next 48 hours | 0.5-1 hour plus monitoring | Stable service, deployment and restore verified |
| EC2 retirement | After observation | 0.5-1 hour | Owner explicitly authorizes retirement |

## Preparation

- [ ] Select an exact CI-tested revision; do not assume the old server or local branch matches `master`.
- [ ] Confirm fresh-start expectations and choose a backend hostname; retain the old hostname only if controllable independently of its server address.
- [ ] Install OS updates, Docker Engine/Compose, Git, and Caddy/Nginx on Ubuntu LTS; choose a location appropriate for users.
- [ ] Configure non-root deployment access with SSH keys and verify sudo. Docker group access permits administrator-level control.
- [ ] Allow the selected SSH port and HTTP/HTTPS; keep PostgreSQL unpublished and the backend bound to loopback. Check IPv6 and provider firewall rules too.
- [ ] Decide a controlled deployment access method. Administrator-only SSH rules can block GitHub-hosted runners; AWS Systems Manager does not transfer to Contabo.
- [ ] Clone the selected revision and create private root/backend `.env` files from their production examples. A clone does not copy server settings, certificates, volumes, or backups.
- [ ] Match root PostgreSQL credentials to backend credentials. Set `DB_HOST=postgres`, `DB_SYNC=false`, and a fresh JWT secret so old tokens cannot authenticate against reused numeric IDs.
- [ ] Set backend OpenAI/Google credentials privately, `CORS_ORIGIN`, `FRONTEND_URL`, and `COOKIE_SAME_SITE` appropriately. Production cookies require HTTPS.
- [ ] Configure HTTPS and Google callback registration. Keep old redirect URIs until retirement; update Vercel's API URL only when the new API is ready.
- [ ] Configure log rotation, resource monitoring, and encrypted off-server PostgreSQL backups; verify restoration into an isolated recovery database.

## Migration Mechanism

Startup order: PostgreSQL accepts TCP connections, the one-shot `migrate` service completes successfully, then the backend starts. `DB_SYNC` stays false. Initial setup and later schema changes use the same TypeORM migration history.

| File | Purpose |
| --- | --- |
| `backend/database/001-initial-schema.sql` | Immutable complete baseline SQL, including historical final columns |
| `backend/src/migrations/active/1796400000000-InitialSchema.ts` | Executes that SQL as the first tracked migration |
| `backend/src/database/data-source.ts` | Loads server/test configuration, entities, and only compiled migrations from `active/` |
| `backend/src/database/migrate.ts` | Takes a PostgreSQL advisory lock, applies pending migrations transactionally, and exits nonzero on failure |
| `backend/test/database-bootstrap.e2e-spec.ts` | Tests baseline parity, constraints, hidden legacy data, repeat runs, later upgrades, and failure rollback |

TypeORM records successful migrations in `migrations`. Repeated runs skip applied entries and preserve records. A later migration changes only the schema/data specified in its reviewed SQL. All pending transactional migrations run in one transaction; failure rolls them back and blocks initial backend startup. Concurrent migration processes fail rather than racing. Existing backend containers are not automatically stopped by a failed dependency, so releases still require compatible schema changes and health verification.

There is no PostgreSQL init-directory mount and no second initialization mechanism. The baseline intentionally fails on an already-populated schema without the expected history; it does not adopt old databases or erase them. AWS data adoption requires a separate plan. Baseline rollback is intentionally disabled to prevent accidental destruction of all application tables.

## Historical Conflicts and Decisions

Historical files remain unchanged outside `src/migrations/active/`; the runner excludes that incomplete old chain. Never execute it after the new baseline or pretend those old migrations ran.

| Difference | Decision and recommendation |
| --- | --- |
| Historical `analyses.fullResponse` was absent from the entity | Include nullable JSONB in the baseline and map it with `select: false`. Normal reads omit it; explicit selection is supported. Preserve it until retirement is explicitly approved. |
| Password migration's named unique index differs from current entity constraints | Preserve current uniqueness enforcement; do not add another redundant index merely to copy a name. |
| One-to-one metadata produces equivalent unique constraints | Retain them. Any cleanup belongs in a separate reviewed entity-and-migration change. |
| Early migrations assume existing tables | The complete new baseline creates the final schema directly. |
| Old password backfill reads obsolete `users.passwordHash` | Fresh setup creates only the final `password_credentials` layout; no old records exist to copy. |
| Historical column descriptions differ | Preserve functional types/defaults/nullability and the `fullResponse` description; descriptions do not add data fields. |

## First Deployment

Pause backend CD and wait for queued/in-flight jobs before merging or retargeting deployment secrets. The existing CD destination may still be AWS; do not let this fresh-database baseline deploy there accidentally. Use focused feature branches/PRs, passing CI, human review, and no automatic merge.

After the reviewed revision is on the VM and private environment files are ready, run from the repository root:

```bash
docker compose -f docker-compose.prod.yaml up -d --build backend
docker compose -f docker-compose.prod.yaml ps -a
curl --fail http://127.0.0.1:4000/health
```

Use the configured `BACKEND_PORT` if different. Confirm `migrate` exited successfully, inspect history privately, and test database-backed operations: `/health` confirms application responsiveness only. Never print `.env` files or commit migration logs containing production details.

## Future Database Changes

Change entities on a feature branch, then generate a migration against an isolated development database already migrated to the previous release. Run from `backend/`:

```bash
npm run build
npm run migration:generate -- src/migrations/active/DescribeChange
npm run build
npm run migration:run
```

Review generated `up`/`down` SQL before applying it, particularly drops, renames, nullability, and data backfills. Never generate against production. The command creates a new timestamped TypeScript file; rebuild to make it available to the compiled runner. Commit it with the entity change. Do not edit the initial SQL or past migrations once applied. Add only transactional migrations to this runner; operations such as concurrent index creation need a separately reviewed execution strategy.

Test a fresh database and an upgrade containing representative existing records. Automated tests must mock Google, OpenAI, and other external services and use disposable databases. Before release, run backend lint, coverage, E2E tests, build, and the closest Docker/CI verification; document any unavailable checks. A failed migration must leave records/history intact and prevent first backend startup. Later Compose deployments apply only pending migrations.

## Launch and Recovery

1. Agree a launch abort deadline, announce the fresh start, drain the old backend's requests, and stop its writers before switching traffic.
2. Verify new-user flows under controlled access. No AWS dump, restore, or reconciliation is involved. Keep disposable validation records separate from actual accounts.
3. If changing DNS, lower TTL at least one previous TTL interval beforehand and check both address families. If changing hostname, update Google callback settings and Vercel's `NEXT_PUBLIC_API_BASE_URL`, then redeploy Vercel.
4. Open traffic only after HTTPS, password/Google signup/login, profile, protected routes, new jobs, saved results, session refresh, and logout work. Confirm old tokens are rejected and cross-user access is blocked.
5. Test analysis through mocked integration tests; perform a paid live analysis check only when deliberately agreed. Verify neither the database nor backend port is public.
6. Observe errors, latency, memory, CPU, disk, connections, and restarts for at least 48 hours. Confirm scheduled backups and an isolated restore work.

Before new production writes, an aborted launch may temporarily return to the old backend, clearly communicating that it has a separate old dataset. After new writes, preserve a Contabo backup and fix forward or restore Contabo data; silently switching to the old database would hide new accounts and records. Database changes may require recovery beyond a code rollback. Keep one public backend active and never run `docker compose down -v` on production.

For CD, update the `production` environment's `EC2_HOST`, `EC2_USER`, `EC2_APP_DIR`, `EC2_SSH_KEY`, and `EC2_KNOWN_HOSTS` to the new destination; names may remain unchanged. Pin the verified host key, preserve strict checking, and confirm runner access. Re-enable CD only after the destination matches the selected release and verify a successful CI-gated deployment.

Retire EC2 only after observation, expired DNS caches, confirmed Contabo recovery/deployment, and the owner's explicit instruction. Agree retention or deletion of old AWS data separately. Review remaining billable storage/addresses and obsolete credentials privately; stopping an instance does not eliminate every charge.

## References

- [Project guidance](../AGENTS.md), [project context](../.ai/project-context.md), and [original deployment summary](deployment-summary.md).
- [Deployment/code rollback runbook](backend-deployment-runbook.md), [production Compose](../docker-compose.prod.yaml), and [backend CD](../.github/workflows/backend-deploy.yml).
- [Contabo specifications](https://docs.contabo.com/docs/servers-hosting/vps/) and [snapshot limitations](https://help.contabo.com/en/support/solutions/articles/103000270385-how-do-i-create-a-snapshot-of-my-server-). Snapshots supplement independent, restorable database backups.
