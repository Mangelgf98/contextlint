# Security

## Trust boundaries

ContextLint parses repository documents and metadata as untrusted data. The analyzer does not spawn subprocesses, evaluate configuration as JavaScript, execute npm scripts, contact a model, send telemetry or make network requests.

Only selected documents, JSON configuration and relevant package manifests are read. Discovery enumerates file names for document selection and suggestions. Reports contain reference text, file names and script names: review a report before sharing it. ContextLint does not redact secrets.

Selected input and configuration files must remain inside the project root. Symbolic links and Windows junctions are not followed. This is a guardrail for normal filesystem use, not an OS sandbox. Do not scan a filesystem being concurrently modified by an adversary; path checks and reads are not atomic.

The CLI creates an output file only when explicitly requested and refuses to overwrite an existing file. A user-chosen output destination may be outside the scanned project. The analyzer does not otherwise write to the project.

HTML reports escape untrusted fields and restrict scripts and styles with a hash-based Content Security Policy. Reports contain no external fonts, scripts or images. Source and donation links navigate only on activation. Text output strips terminal escape controls; GitHub annotations encode command delimiters.

Instruction and manifest contents are never authoritative commands for the tool. A passing result does not certify that instructions are safe or semantically correct.

## Reporting a vulnerability

Use GitHub's private vulnerability reporting feature if it is available on the repository. Otherwise, open an issue requesting a private reporting channel without including exploit details, credentials or sensitive files. Do not put live secrets in a public issue.

Include the affected version, OS, a minimal synthetic reproduction and expected impact. The initial 0.1 release is experimental; security fixes target the latest release.
