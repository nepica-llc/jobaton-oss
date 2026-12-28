# Security Policy

## Supported versions

| Version | Supported |
|---------|-----------|
| 1.x     | Yes       |

## Reporting a vulnerability

If you discover a security vulnerability, please report it privately.

**Do not open a public issue.**

Email [security@nepica.com](mailto:security@nepica.com) with:

- A description of the vulnerability.
- Steps to reproduce.
- Impact assessment.

We will acknowledge receipt within 48 hours and aim to provide a fix or mitigation within 7 days for critical issues.

## Security model

Jobaton OSS is a **single-user, self-hosted** application. It is not designed to be exposed to the public internet.

- There is no built-in authentication. The Docker Compose file binds to `127.0.0.1` only.
- If you need remote access, place it behind a reverse proxy with authentication (e.g. Caddy, nginx, Cloudflare Tunnel).
- API keys are stored in the local SQLite database and sent only to the AI provider you configure.
- Resume data stays on disk in the `DATA_DIR` volume.

## Credential handling

- AI provider keys are stored in the local SQLite database, not in environment variables by default.
- Keys set via environment variables take priority and are never written to the database.
- The API never includes credentials in error responses or logs.
