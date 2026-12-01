# Rules and limits

ContextLint checks concrete, static references.

## CL001: Missing path

Recognizes paths in inline backticks: explicit relative paths, directory paths ending in a slash, dotfiles, Dockerfile, Makefile and common source/document/configuration extensions.

In a file named `SKILL.md`, relative inline paths resolve from the skill folder. For example, `scripts/check.py` in `skills/review/SKILL.md` points to `skills/review/scripts/check.py`. Other instruction documents resolve inline paths from the project root, including nested `AGENTS.md` files. A leading slash always selects the project root. A trailing slash requires a directory. Case sensitivity follows the host filesystem. See the [Agent Skills file reference convention](https://agentskills.io/specification#file-references).

URL schemes, drive-qualified Windows paths, scoped package names, whitespace, template placeholders and glob expressions are not supported as inline paths. Paths with spaces can be checked through Markdown angle-bracket link destinations. Line-number suffixes are not interpreted.

When a missing path has an existing basename elsewhere in the indexed project, up to three candidates are shown. These are filename matches, not automatic rename detection.

## CL002: Missing npm script

Recognizes simple npm run and npm run-script commands in inline code and fences labeled sh, bash, shell, console, terminal, zsh, powershell, pwsh, cmd or bat.

For each document, search its directory and then parent directories up to the selected root for package.json. Check whether scripts has an own property with the requested name. Never execute the script.

Known workspace flags and directory-changing shell operations cause affected commands to be skipped. No manifest means a skipped check. Invalid manifest JSON or an invalid scripts object is a scan error. npm lifecycle aliases, yarn, pnpm, bun, Make, shell variables and shell interpretation are outside this release.

Commands in unlabelled or other-language fences are not checked. Quoted examples containing command-shaped text may still be recognized inside shell fences: use a text fence for illustrative output. Multi-line shell syntax and subshell scope are not fully modeled.

## CL003: Broken local link

Checks inline Markdown links, images and reference definitions. Relative destinations resolve from the document's directory. Root-relative destinations resolve from the project root. URL-encoded path segments, angle-bracket destinations and balanced parentheses are supported.

External URLs, fragments without a path, query-only links and template destinations are ignored. If a path has a fragment or query, only the path is checked. Heading IDs, extensionless documentation routes, HTML links, wiki links and full CommonMark conformance are outside this release.

Reference definitions are checked even if currently unused. Escape sequences and deeply nested Markdown constructs may not be recognized. Inline code examples and HTML comments are excluded from link checks.

## Discovery

Default document names:

```text
**/AGENTS.md
**/CLAUDE.md
**/SKILL.md
**/.cursorrules
.github/copilot-instructions.md
.github/instructions/**/*.instructions.md
.cursor/rules/**/*.mdc
```

The patterns above describe discovery; configuration and CLI file arguments take exact paths, not globs.

Skill checks cover the Markdown body. An opening YAML frontmatter block delimited by `---` and closed with `---` or `...` is skipped. Metadata validation and paths embedded in shell arguments are outside these checks.

Default excluded directory basenames: .git, node_modules, .next, .nuxt, .cache, .venv, venv, dist, build, coverage, vendor, reports. Gitignore files are not interpreted. Additional basenames can be configured. Explicitly selected files can be inside an excluded directory, but symbolic links are still rejected.

All non-excluded file names are indexed for same-basename suggestions. Contents are read only for selected documents, configuration and relevant package manifests. Symlinks and Windows junctions are not followed. References outside the project are skipped, while selected input or configuration paths outside it are errors.

## Resource limits

- 1 MiB per instruction document, manifest or configuration file.
- 30,000 directory entries and 80 levels of directory depth during discovery.
- 16 KiB per parsed line. Oversize lines appear in skipped items.

Exceeding the file or discovery limits is an error, never a silent clean report. Narrow the selected project root or exclude large generated directories. Permission errors also stop the scan.

## Exceptions and coverage

An exception matches rule, source file and reference text exactly. A non-empty reason is mandatory. Ignored findings remain visible in JSON and HTML reports. Exceptions currently apply to every matching occurrence in that source file; they are not line-specific.

The summary's references count includes recognized checks that were evaluated, including suppressed findings. Skipped items include recognized unsupported commands, out-of-root references and symbolic links encountered in discovery; they are not a count of every unrecognized syntax form. Zero findings means only that the checks actually performed passed.
