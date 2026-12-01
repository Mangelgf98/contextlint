#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { lintProject, VERSION } from '../src/index.mjs';
import { renderText, renderHtml, renderGitHub } from '../src/report.mjs';

const help = `ContextLint ${VERSION}
Check that your AI instructions still match your code.

Usage: contextlint [directory] [options]

  --file <path>       Scan this file, relative to the project root (repeatable)
  --config <path>     Read a JSON configuration inside the project root
  --format <format>   text (default), json, html, or github
  --output <path>     Create a report file, relative to the current directory
  --help, -h         Show this help
  --version, -v      Show the version

Existing output files are never overwritten. Use a new report filename.
Defaults: AGENTS.md, CLAUDE.md, SKILL.md, .cursorrules and supported IDE instruction files.
Exit codes: 0 = supported checks passed; 1 = findings; 2 = usage or scan error.
Documentation: https://github.com/Mangelgf98/contextlint
`;

function parseArgs(args) {
  const result = { directory: '.', files: [], format: 'text' };
  let positional = false;
  for (let index = 0; index < args.length; index++) {
    const value = args[index];
    if (value === '--help' || value === '-h') return { help: true };
    if (value === '--version' || value === '-v') return { version: true };
    if (['--file', '--config', '--format', '--output'].includes(value)) {
      const next = args[++index];
      if (!next || next.startsWith('--')) throw new Error(`Missing value for ${value}.`);
      if (value === '--file') result.files.push(next);
      else result[value.slice(2)] = next;
    } else if (value.startsWith('-')) throw new Error(`Unknown option: ${value}`);
    else if (positional) throw new Error('Only one project directory is accepted.');
    else { result.directory = value; positional = true; }
  }
  if (!['text', 'json', 'html', 'github'].includes(result.format)) throw new Error('Format must be text, json, html or github.');
  return result;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) { process.stdout.write(help); return; }
  if (options.version) { process.stdout.write(`${VERSION}\n`); return; }
  const report = await lintProject(options.directory, options);
  const output = options.format === 'json' ? JSON.stringify(report, null, 2) + '\n' : options.format === 'html' ? renderHtml(report) : options.format === 'github' ? renderGitHub(report) : renderText(report);
  if (options.output) {
    const target = path.resolve(options.output);
    // Exclusive creation prevents accidentally replacing source files or reports.
    await fs.mkdir(path.dirname(target), { recursive: true });
    try { await fs.writeFile(target, output, { flag: 'wx' }); }
    catch (error) {
      if (error.code === 'EEXIST') throw new Error('Output already exists. Choose a new filename; no file was overwritten.');
      throw error;
    }
    process.stderr.write(`Report created. ${report.summary.findings} finding(s).\n`);
  } else process.stdout.write(output);
  process.exitCode = report.summary.findings ? 1 : 0;
}

main().catch(error => {
  const message = String(error.message).replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g, ' ');
  process.stderr.write(`ContextLint: ${message}\n`);
  process.exitCode = 2;
});
