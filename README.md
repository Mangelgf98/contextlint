<p align="center"><img src="docs/brand/banner.svg" alt="ContextLint. Keep your AI instructions grounded in your code." width="960"></p>

<p align="center">
  <a href="https://github.com/Mangelgf98/contextlint/actions/workflows/ci.yml"><img src="https://github.com/Mangelgf98/contextlint/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-a9ef83?labelColor=161b22" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/runtime-Node.js%2022%2B-a9ef83?labelColor=161b22" alt="Node.js 22 or newer">
  <img src="https://img.shields.io/badge/dependencies-0-a9ef83?labelColor=161b22" alt="Zero runtime dependencies">
</p>

<p align="center"><a href="docs/README.es.md">Español</a> · <a href="#quick-start">Quick start</a> · <a href="docs/rules.md">Rules & limits</a> · <a href="CONTRIBUTING.md">Contribute</a> · <a href="https://www.paypal.com/paypalme/Miguelangelgf98">Support the project</a></p>

**ContextLint checks whether the paths, npm scripts and local Markdown links in your AI instructions still exist.** It also checks the resources bundled with agent skills. If a `SKILL.md` points to a checklist that moved, the report shows the line to edit and any matching filenames.

Code moves. Scripts change. Instructions get left behind. Run a local audit before starting an AI session, or check instructions in your pull requests.

```text
AGENTS.md:7:26  CL001
  Path "src/auth.ts" does not exist.
  Same filename found at src/security/auth.ts. Verify before updating the reference.

AGENTS.md:13:6  CL002
  npm script "test:unit" is not declared in package.json.
  Available scripts: build, check, test.
```

## Why ContextLint

- **Evidence you can inspect.** Concrete reference checks with stable rule IDs.
- **Local by design.** No accounts, uploads, telemetry or model calls.
- **Read-only analysis.** Does not execute repository scripts, install packages or change instructions.
- **Small distribution.** Plain Node.js modules, zero runtime dependencies, no build step.
- **Fits your workflow.** Terminal, JSON, GitHub annotations and a standalone interactive HTML report.
- **Explicit exceptions.** Ignore a specific finding with a documented reason.

ContextLint checks references, not whether an entire explanation is correct. It is not a secret scanner, prompt-injection detector or code sandbox. See [security and trust boundaries](SECURITY.md).

## Quick start

Requires Node.js 22 or newer. Designed for Windows, macOS and Linux.

```sh
git clone https://github.com/Mangelgf98/contextlint.git
cd contextlint
node bin/contextlint.mjs examples/demo
```

The demo prints four intentional findings and exits with code **1**. You can run it repeatedly. To check your own project, pass its directory from the cloned tool directory:

```sh
node bin/contextlint.mjs /path/to/your-project
```

On Windows, quote paths containing spaces:

```powershell
node bin/contextlint.mjs "D:\Projects\My App"
```

For a global command, optionally run `npm link` in the tool directory. You can then use `contextlint` from your own project. ContextLint releases are distributed through GitHub.

## Reports

```sh
# Human-readable output
contextlint .

# Select documents explicitly; paths are relative to the project root
contextlint . --file AGENTS.md --file docs/ai-context.md

# Machine-readable output
contextlint . --format json

# Create an interactive HTML report to open in any modern browser
contextlint . --format html --output context-audit.html

# Annotate files during a GitHub Actions run
contextlint . --format github
```

The HTML report includes filters, search, inspected files, exceptions and coverage notes. It has no external assets and works offline. Source and donation links only navigate when you click them.

Output files are created only with `--output`; existing files are never overwritten. Output paths are relative to your current working directory.

### Try the demo

From the tool directory:

```sh
npm run demo
```

Open `reports/demo.html` to explore the four findings. To save another copy, choose a new `--output` filename.

## What gets checked

| Rule | Check | Resolution |
| --- | --- | --- |
| `CL001` | Concrete paths written in inline code | Relative to the folder containing `SKILL.md` for skills, otherwise the project root. A leading slash selects the project root |
| `CL002` | Simple `npm run NAME` and `npm run-script NAME` commands | Scripts in the nearest ancestor `package.json` |
| `CL003` | Local Markdown links, images and reference definitions | Relative to the document; a leading slash means project root |

By default, ContextLint discovers:

- `AGENTS.md`, `CLAUDE.md`, `SKILL.md` and `.cursorrules`, including nested directories.
- The root GitHub Copilot instruction file.
- `.mdc` files under the root Cursor rules directory.
- `.instructions.md` files under the root GitHub instructions directory.

See [the full rules and discovery specification](docs/rules.md) for exact paths and supported syntax.

External links, heading anchors, template paths, glob expressions and non-shell code examples are not checked. Workspace-scoped commands and commands following directory changes are skipped when recognized. Unsupported syntax is not a passing check.

## Configuration

Add a `.contextlint.json` file to your project:

```json
{
  "files": ["AGENTS.md", "docs/ai-context.md"],
  "ignoreDirectories": ["generated"],
  "ignore": [
    {
      "rule": "CL001",
      "file": "AGENTS.md",
      "reference": "generated/schema.json",
      "reason": "Created by the schema generator before development."
    }
  ]
}
```

File lists and exception fields use exact matches, not globs. Use forward slashes in exception file paths. CLI `--file` arguments replace the configured file list. Unknown configuration keys are errors. A [JSON Schema](contextlint.schema.json) is included for editor integration.

## GitHub Actions

The repository includes a reusable composite action. Pin the ContextLint action to a reviewed commit SHA in production. The example uses the release tag for readability.

```yaml
name: AI instruction audit
on: [push, pull_request]
permissions:
  contents: read
jobs:
  context:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@d23441a48e516b6c34aea4fa41551a30e30af803 # v6
        with:
          persist-credentials: false
      - uses: actions/setup-node@249970729cb0ef3589644e2896645e5dc5ba9c38 # v6
        with:
          node-version: '24'
          package-manager-cache: false
      - uses: Mangelgf98/contextlint@v0.2.0
```

The action accepts a `directory` input, defaulting to the checked-out workspace. Configure document selection through the project's JSON configuration. Findings produce warnings on the referenced lines and fail the step.

## Exit codes

| Code | Meaning |
| --- | --- |
| `0` | Supported checks passed; review skipped items for coverage |
| `1` | One or more findings need review |
| `2` | Invalid arguments, configuration, missing input or an incomplete scan |

## Library API

The engine can also be imported from a local checkout:

```js
import { lintProject } from './src/index.mjs';

const report = await lintProject('/path/to/project', {
  files: ['AGENTS.md']
});
console.log(report.diagnostics);
```

JSON output has a versioned envelope (`schemaVersion: 1`), project-relative paths and deterministic ordering. There are no timestamps or absolute project paths in normal reports.

## Development

```sh
npm run check
npm test
npm run lint:context
```

See [CONTRIBUTING.md](CONTRIBUTING.md), [the changelog](CHANGELOG.md) and [security policy](SECURITY.md). The test suite covers reference resolution, monorepos, symbolic links, report escaping, configuration errors and CLI exit codes.

## Support

ContextLint is free and open source under the [MIT license](LICENSE). Contributions, reproducible bug reports and documentation improvements are welcome.

<a href="https://www.paypal.com/paypalme/Miguelangelgf98"><img src="docs/brand/support.svg" alt="Support ContextLint with PayPal" width="218" height="42"></a>

Donations support maintenance. All features remain available to everyone.
