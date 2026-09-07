# Contributing

Small, reproducible improvements are welcome. Start with an issue for a new rule or behavior change so its scope and false-positive risks can be discussed.

## Local development

Use Node.js 22 or newer. There is no build step and no dependency installation.

```sh
npm run check
npm test
npm run lint:context
```

Tests use temporary synthetic projects. Do not add private repositories, real credentials or copied chat histories as fixtures.

## Changes

- Keep checks deterministic and explain every finding with evidence.
- Add a behavioral regression test for changed parser or resolution behavior.
- Describe unsupported syntax honestly; avoid guessing shell semantics.
- Preserve the local, read-only analyzer and zero runtime dependencies.
- Escape untrusted content in every output format.
- Update the rule documentation and changelog when behavior changes.

Open a pull request with the problem, resulting behavior and validation. Use ordinary, respectful language in issues and reviews. Report vulnerabilities according to SECURITY.md.
