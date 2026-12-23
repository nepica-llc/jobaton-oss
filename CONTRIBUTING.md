# Contributing to Jobaton OSS

Thank you for your interest in contributing.

## Getting started

```bash
git clone https://github.com/nepica-llc/jobaton-oss.git
cd jobaton-oss
pnpm install   # requires pnpm 9+
pnpm dev       # starts API on :3001 and web on :5173
```

## Making changes

1. Open an [issue](https://github.com/nepica-llc/jobaton-oss/issues) describing the bug or feature.
2. Fork the repository and create a feature branch from `main`.
3. Make your changes. Run `pnpm dev` to verify locally.
4. Run the test suite: `cd api && npx vitest run`.
5. Open a pull request against `main`.

## Code style

- TypeScript for both API and web.
- Use existing patterns and helpers before adding new abstractions.
- No comments unless the _why_ is non-obvious.
- Format with the project's default Prettier/ESLint config if present.

## Tests

- New non-trivial logic should include at least one test.
- Tests use [vitest](https://vitest.dev/) in the `api/` package.
- Run with: `cd api && npx vitest run`.

## Security

If you find a security vulnerability, **do not open a public issue**. See [SECURITY.md](SECURITY.md) for responsible disclosure instructions.

## License

By contributing, you agree that your contributions will be licensed under the [MIT License](LICENSE).
