import fs from 'node:fs/promises';
import path from 'node:path';
import { extractReferences } from './markdown.mjs';

export const VERSION = '0.2.0';
export const RULES = Object.freeze({
  CL001: { title: 'Missing path', description: 'A concrete inline path does not exist.' },
  CL002: { title: 'Missing npm script', description: 'A documented npm script is not declared in the nearest package.json.' },
  CL003: { title: 'Broken local link', description: 'A local Markdown destination does not exist.' },
});
const DEFAULT_IGNORES = new Set(['.git', 'node_modules', '.next', '.nuxt', '.cache', '.venv', 'venv', 'dist', 'build', 'coverage', 'vendor', 'reports']);
const MAX_BYTES = 1024 * 1024;
const MAX_ENTRIES = 30000;
const slash = value => value.split(path.sep).join('/');
const within = (root, target) => { const rel = path.relative(root, target); return rel === '' || (!rel.startsWith(`..${path.sep}`) && rel !== '..' && !path.isAbsolute(rel)); };
const relative = (root, target) => slash(path.relative(root, target));

export class ContextLintError extends Error {
  constructor(message) { super(message); this.name = 'ContextLintError'; }
}

async function readLimited(file, label) {
  const stat = await fs.stat(file);
  if (!stat.isFile()) throw new ContextLintError(`${label} is not a regular file.`);
  if (stat.size > MAX_BYTES) throw new ContextLintError(`${label} exceeds the 1 MiB file limit.`);
  return fs.readFile(file, 'utf8');
}

async function safePath(root, candidate) {
  if (!within(root, candidate)) return 'outside';
  const segments = path.relative(root, candidate).split(path.sep).filter(Boolean);
  let current = root;
  for (const segment of segments) {
    current = path.join(current, segment);
    try {
      const stat = await fs.lstat(current);
      if (stat.isSymbolicLink()) return 'symlink';
    } catch (error) {
      if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return 'missing';
      throw error;
    }
  }
  return 'exists';
}

async function readConfig(root, configFile) {
  const target = path.resolve(root, configFile ?? '.contextlint.json');
  const status = await safePath(root, target);
  if (status === 'missing' && !configFile) return { files: [], ignore: [], ignoreDirectories: [] };
  if (status !== 'exists') throw new ContextLintError(`Configuration must be an existing file inside the project without symbolic links (${status}).`);
  let data;
  try { data = JSON.parse(await readLimited(target, 'Configuration')); }
  catch (error) { throw new ContextLintError(`Cannot read configuration: ${error.message}`); }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new ContextLintError('Configuration must be a JSON object.');
  const allowed = new Set(['files', 'ignore', 'ignoreDirectories', '$schema']);
  for (const key of Object.keys(data)) if (!allowed.has(key)) throw new ContextLintError(`Unknown configuration option: ${key}`);
  for (const key of ['files', 'ignoreDirectories']) {
    if (data[key] !== undefined && (!Array.isArray(data[key]) || data[key].some(item => typeof item !== 'string' || !item.trim()))) throw new ContextLintError(`${key} must be an array of non-empty strings.`);
  }
  if ((data.ignoreDirectories ?? []).some(item => /[\\/]/.test(item) || item === '.' || item === '..')) throw new ContextLintError('ignoreDirectories accepts directory names, not paths.');
  if (data.ignore !== undefined && !Array.isArray(data.ignore)) throw new ContextLintError('ignore must be an array.');
  for (const entry of data.ignore ?? []) {
    if (!entry || typeof entry !== 'object' || !Object.hasOwn(RULES, entry.rule) || typeof entry.file !== 'string' || !entry.file.trim() || typeof entry.reference !== 'string' || !entry.reference.trim() || typeof entry.reason !== 'string' || !entry.reason.trim() || Object.keys(entry).some(key => !['rule', 'file', 'reference', 'reason'].includes(key))) {
      throw new ContextLintError('Each ignore needs a valid rule, file, reference and non-empty reason; no other fields are allowed.');
    }
  }
  return { files: data.files ?? [], ignore: data.ignore ?? [], ignoreDirectories: data.ignoreDirectories ?? [] };
}

async function inventory(root, ignoreDirectories) {
  const files = [];
  const skipped = [];
  const ignored = new Set([...DEFAULT_IGNORES, ...ignoreDirectories]);
  let count = 0;
  async function visit(directory, depth) {
    if (depth > 80) throw new ContextLintError('Directory depth exceeds 80. Narrow the project root.');
    const entries = await fs.readdir(directory, { withFileTypes: true });
    entries.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
    for (const entry of entries) {
      if (++count > MAX_ENTRIES) throw new ContextLintError('Project exceeds 30,000 entries. Add ignoreDirectories to the configuration or narrow the project root.');
      const target = path.join(directory, entry.name);
      if (entry.isSymbolicLink()) { skipped.push({ file: relative(root, target), reason: 'Symbolic links are not followed.' }); continue; }
      if (entry.isDirectory()) { if (!ignored.has(entry.name)) await visit(target, depth + 1); }
      else if (entry.isFile()) files.push(relative(root, target));
    }
  }
  await visit(root, 0);
  return { files, skipped };
}

function isContextFile(file) {
  const name = path.posix.basename(file);
  return ['AGENTS.md', 'CLAUDE.md', 'SKILL.md', '.cursorrules'].includes(name) || file === '.github/copilot-instructions.md' || /^\.cursor\/rules\/.+\.mdc$/.test(file) || /^\.github\/instructions\/.+\.instructions\.md$/.test(file);
}

function linkPath(value) {
  if (!value || /^(?:[a-z][\w+.-]*:|\/\/|#|\?)/i.test(value)) return null;
  const target = value.split(/[?#]/, 1)[0];
  if (!target || /[{}<>*]/.test(target)) return null;
  try { return decodeURIComponent(target); } catch { return target; }
}

function indexCandidates(files) {
  const index = new Map();
  for (const file of files) {
    const name = path.posix.basename(file);
    const candidates = index.get(name);
    if (!candidates) index.set(name, [file]);
    else if (candidates.length < 3) candidates.push(file);
  }
  return index;
}

export async function lintProject(directory = '.', options = {}) {
  let root;
  try {
    root = await fs.realpath(path.resolve(directory));
    if (!(await fs.stat(root)).isDirectory()) throw new Error('Not a directory');
  } catch { throw new ContextLintError('Project root must be an existing directory.'); }
  const config = await readConfig(root, options.config);
  const listing = await inventory(root, config.ignoreDirectories);
  const selected = options.files?.length ? options.files : config.files.length ? config.files : listing.files.filter(isContextFile);
  const documents = [...new Set(selected.map(file => relative(root, path.resolve(root, file))))].sort();
  if (!documents.length) throw new ContextLintError('No instruction files found. Use --file README.md or configure files in .contextlint.json.');
  const diagnostics = [];
  const suppressed = [];
  const skipped = [...listing.skipped];
  const packages = new Map();
  let candidatesByName;
  const checkedFiles = [];
  let references = 0;
  async function nearestPackage(document) {
    let current = path.dirname(document);
    while (within(root, current)) {
      const target = path.join(current, 'package.json');
      const status = await safePath(root, target);
      if (status === 'exists') {
        if (!packages.has(target)) {
          let data;
          try { data = JSON.parse(await readLimited(target, relative(root, target))); }
          catch (error) { throw new ContextLintError(`Cannot read ${relative(root, target)}: ${error.message}`); }
          if (!data || typeof data !== 'object' || Array.isArray(data) || (data.scripts !== undefined && (!data.scripts || typeof data.scripts !== 'object' || Array.isArray(data.scripts) || Object.values(data.scripts).some(value => typeof value !== 'string')))) throw new ContextLintError(`Invalid scripts object in ${relative(root, target)}.`);
          packages.set(target, data.scripts ?? {});
        }
        return { file: relative(root, target), scripts: packages.get(target) };
      }
      if (status === 'symlink') return null;
      if (current === root) break;
      current = path.dirname(current);
    }
    return null;
  }
  for (const file of documents) {
    const absolute = path.resolve(root, file);
    const status = await safePath(root, absolute);
    if (status !== 'exists') throw new ContextLintError(`Cannot scan ${file}: ${status}. Instruction files must be inside the project without symbolic links.`);
    const source = await readLimited(absolute, file);
    const isSkill = path.basename(absolute) === 'SKILL.md';
    const extracted = extractReferences(source, { skipFrontmatter: isSkill });
    skipped.push(...extracted.skipped.map(item => ({ file, ...item })));
    checkedFiles.push(file);
    for (const ref of extracted.refs) {
      let diagnostic;
      if (ref.kind === 'script') {
        const manifest = await nearestPackage(absolute);
        if (!manifest) { skipped.push({ file, line: ref.line, reason: 'No readable package.json in the document ancestry.', reference: ref.value }); continue; }
        references++;
        if (!Object.hasOwn(manifest.scripts, ref.value)) diagnostic = {
          rule: 'CL002', message: `npm script "${ref.value}" is not declared in ${manifest.file}.`,
          evidence: manifest.file, suggestion: Object.keys(manifest.scripts).length ? `Available scripts: ${Object.keys(manifest.scripts).sort().join(', ')}.` : 'This package declares no npm scripts.', candidates: [],
        };
      } else {
        const value = ref.kind === 'link' ? linkPath(ref.value) : ref.value;
        if (value === null) continue;
        if (value.includes('\0')) { skipped.push({ file, line: ref.line, reference: ref.value, reason: 'Invalid path contains a null byte.' }); continue; }
        const normalized = value.replaceAll('\\', '/');
        const documentRelative = (isSkill || ref.kind === 'link') && !normalized.startsWith('/');
        const base = documentRelative ? path.dirname(absolute) : root;
        const target = path.resolve(base, normalized.replace(/^\/+/, ''));
        const targetStatus = await safePath(root, target);
        if (targetStatus === 'outside' || targetStatus === 'symlink') { skipped.push({ file, line: ref.line, reference: ref.value, reason: targetStatus === 'outside' ? 'Reference resolves outside the project.' : 'Reference crosses a symbolic link.' }); continue; }
        references++;
        let missing = targetStatus === 'missing';
        if (!missing && normalized.endsWith('/')) missing = !(await fs.stat(target)).isDirectory();
        if (missing) {
          candidatesByName ??= indexCandidates(listing.files);
          const candidates = [...(candidatesByName.get(path.posix.basename(normalized)) ?? [])];
          diagnostic = {
            rule: ref.kind === 'link' ? 'CL003' : 'CL001',
            message: ref.kind === 'link' ? `Local link "${ref.value}" has no existing destination.` : `Path "${ref.value}" does not exist${normalized.endsWith('/') ? ' as a directory' : ''}.`,
            evidence: relative(root, target), candidates,
            suggestion: candidates.length ? `Same filename found at ${candidates.join(', ')}. Verify before updating the reference.` : 'Update the reference or document an intentional exception.',
          };
        }
      }
      if (!diagnostic) continue;
      const result = { file, line: ref.line, column: ref.column, severity: 'warning', reference: ref.value, ...diagnostic };
      const ignored = config.ignore.find(item => item.rule === result.rule && item.file === file && item.reference === ref.value);
      if (ignored) suppressed.push({ ...result, reason: ignored.reason });
      else diagnostics.push(result);
    }
  }
  diagnostics.sort((a, b) => a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line || a.column - b.column || a.rule.localeCompare(b.rule));
  return {
    schemaVersion: 1, version: VERSION, project: path.basename(root),
    summary: { files: checkedFiles.length, references, findings: diagnostics.length, suppressed: suppressed.length, skipped: skipped.length },
    files: checkedFiles, diagnostics, suppressed, skipped,
  };
}
