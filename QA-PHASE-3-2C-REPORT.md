# Jobaton OSS — Phase 3.2C Docker and installation report

## Verification

- `docker compose config`: PASS. Both services, loopback-only port binding,
  persistent volumes, restart policies, and `no-new-privileges` render as
  configured.
- Production web/API build: PASS.
- Disposable production-mode API smoke test with a temporary `DATA_DIR`:
  PASS. `/api/health` returned HTTP 200 and `/api/profiles` returned the
  default profile.

## Blocker

The Docker CLI is installed, but the current Windows account cannot access the
Docker Engine named pipe. `docker info` fails with access denied while opening
`//./pipe/docker_engine`. Therefore `docker build` and a real container
start/persistence/restart test remain **BLOCKED**. No Docker permissions or
desktop settings were changed, and no existing containers or volumes were
modified.

## Assessment

The compose configuration is statically valid and the built application runs
in disposable production mode outside Docker. Docker release certification is
not complete until a permitted account or CI runner executes the image build,
starts both services, verifies health, and confirms data persistence across a
container restart.

