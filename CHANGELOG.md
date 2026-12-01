# Changelog

## 0.2.0 - 2026-12-02

- Discover `SKILL.md` files and check bundled resource paths from each skill's folder.
- Preserve diagnostic line numbers while skipping skill YAML frontmatter.
- Index same-filename suggestions once per scan that encounters missing paths.
- Include a broken skill reference in the terminal and HTML demos.

## 0.1.0 - 2026-09-07

Initial experimental release.

- Check concrete inline paths, simple npm scripts and local Markdown destinations.
- Discover common AI instruction files or select documents explicitly.
- Resolve scripts from the nearest package manifest for nested projects.
- Report exact source locations and possible same-filename replacements.
- Export text, JSON, GitHub annotations and an interactive offline HTML report.
- Record explicit, justified exceptions and recognized skipped checks.
- Bound input size and discovery depth; reject out-of-root inputs and symbolic links.
- Include a reusable GitHub Action, example fixture and English/Spanish documentation.
