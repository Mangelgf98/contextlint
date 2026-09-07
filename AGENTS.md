# ContextLint contributor instructions

ContextLint checks concrete references in AI instruction documents.

## Structure

- `src/markdown.mjs` extracts supported Markdown references.
- `src/index.mjs` owns discovery, configuration and filesystem checks.
- `src/report.mjs` formats text, JSON-compatible data, GitHub annotations and HTML.
- `bin/contextlint.mjs` owns arguments, explicit report creation and exit codes.
- `test/contextlint.test.mjs` verifies behavior and error handling.

## Constraints

Keep the runtime dependency-free. Do not execute commands read from a repository.
Treat document text, file names and package metadata as untrusted input.
Keep reports deterministic and escape untrusted content in every renderer.
Keep analysis read-only; only the CLI may create an explicitly requested report.
Unsupported checks must not be described as verified facts.

## Verification

Run `npm run check`, `npm test` and `npm run lint:context` after changes.
Add behavioral regression coverage for parser or resolution changes.
The demo fixture intentionally contains stale references.
