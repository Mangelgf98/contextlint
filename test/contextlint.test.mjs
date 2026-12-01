import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { lintProject } from '../src/index.mjs';
import { extractReferences, isConcretePath } from '../src/markdown.mjs';
import { renderHtml, renderText, renderGitHub } from '../src/report.mjs';

const cli = fileURLToPath(new URL('../bin/contextlint.mjs', import.meta.url));

async function fixture(t, files = {}) {
  const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'contextlint-test-')));
  t.after(async () => {
    // Only remove the freshly allocated test directory under the OS temp root.
    assert.equal(path.dirname(root), await fs.realpath(os.tmpdir()));
    assert.ok(path.basename(root).startsWith('contextlint-test-'));
    await fs.rm(root, { recursive: true, force: true });
  });
  for (const [name, content] of Object.entries(files)) {
    const target = path.join(root, name);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, typeof content === 'string' ? content : JSON.stringify(content));
  }
  return root;
}

test('finds three distinct mismatches and records exact source locations', async t => {
  const root = await fixture(t, {
    'AGENTS.md': 'Read `src/auth.ts`.\nRun `npm run test:unit`.\nSee [guide](docs/old.md).',
    'src/security/auth.ts': 'export {}', 'package.json': { scripts: { test: 'never executed' } },
  });
  const result = await lintProject(root);
  assert.deepEqual(result.diagnostics.map(x => [x.rule, x.line, x.column]), [['CL001', 1, 7], ['CL002', 2, 6], ['CL003', 3, 13]]);
  assert.deepEqual(result.diagnostics[0].candidates, ['src/security/auth.ts']);
  assert.equal(result.summary.references, 3);
  assert.ok(!JSON.stringify(result).includes(root));
});

test('correct instructions pass without running malicious package scripts', async t => {
  const root = await fixture(t, {
    'AGENTS.md': '`src/main.ts`\n`npm run test`\n[docs](docs/start.md#anything)',
    'src/main.ts': '', 'docs/start.md': '',
    'package.json': { scripts: { test: 'node -e "require(\'fs\').writeFileSync(\'EXECUTED\',\'yes\')"' } },
  });
  const before = await fs.readFile(path.join(root, 'AGENTS.md'), 'utf8');
  assert.equal((await lintProject(root)).summary.findings, 0);
  assert.equal(await fs.readFile(path.join(root, 'AGENTS.md'), 'utf8'), before);
  await assert.rejects(fs.access(path.join(root, 'EXECUTED')));
});

test('links resolve from document, inline paths from root, scripts from nearest package', async t => {
  const root = await fixture(t, {
    'packages/app/AGENTS.md': '`src/root.ts`\n[guide](guide.md)\n`npm run app`\n`npm run root`',
    'packages/app/guide.md': '', 'src/root.ts': '',
    'package.json': { scripts: { root: '' } }, 'packages/app/package.json': { scripts: { app: '' } },
  });
  const result = await lintProject(root);
  assert.equal(result.summary.findings, 1);
  assert.equal(result.diagnostics[0].reference, 'root');
  assert.equal(result.diagnostics[0].evidence, 'packages/app/package.json');
});

test('supports URL-encoded links, angle destinations, images and reference definitions', async t => {
  const root = await fixture(t, {
    'AGENTS.md': '[a](docs/space%20name.md)\n[b](<docs/space name.md> "title")\n![logo](logo.svg)\n[other]: docs/old.md "title"\n[c](docs/a(b).md)',
    'docs/space name.md': '', 'logo.svg': '', 'docs/a(b).md': '',
  });
  const result = await lintProject(root);
  assert.equal(result.summary.references, 5);
  assert.deepEqual(result.diagnostics.map(x => x.reference), ['docs/old.md']);
});

test('ignores external URLs, anchors, templates, globs and prose', async t => {
  const root = await fixture(t, { 'AGENTS.md': '[a](https://example.org/x)\n[b](mailto:user@example.org)\n[c](#heading)\n[d](//example.org/x)\n`src/*.ts` `<path>/x.ts` `@scope/package`\nThis file is called missing.ts.' });
  const result = await lintProject(root);
  assert.equal(result.summary.references, 0);
  assert.equal(result.summary.findings, 0);
});

test('does not treat comments, inline code links or non-shell fences as instructions', () => {
  const text = '<!--\n`missing.ts`\n-->\n```json\n"npm run no"\n```\n`[example](missing.md)`\nActual `present.ts`';
  const result = extractReferences(text);
  assert.deepEqual(result.refs.map(x => [x.value, x.line]), [['present.ts', 8]]);
});

test('extracts shell commands from fences and ignores nested short fence markers', () => {
  const result = extractReferences('````bash\nnpm run test\n```\nnpm run build\n````');
  assert.deepEqual(result.refs.map(x => x.value), ['test', 'build']);
});

test('skips commands with workspace scope or a directory change', () => {
  const result = extractReferences('`cd app && npm run test`\n`npm run test --workspace app`\n```sh\ncd app\nnpm run test\n```');
  assert.equal(result.refs.length, 0);
  assert.equal(result.skipped.length, 3);
});

test('does not partially match variable script names', () => {
  assert.equal(extractReferences('`npm run test$SUFFIX`\n`npm run $NAME`').refs.length, 0);
});

test('unterminated Markdown link is not diagnosed', () => {
  assert.equal(extractReferences('[example](missing.md').refs.length, 0);
});

test('skips oversize lines explicitly', () => {
  const result = extractReferences('x'.repeat(17000) + '`missing.ts`');
  assert.equal(result.refs.length, 0);
  assert.equal(result.skipped.length, 1);
});

test('path recognition rejects commands, placeholders and URLs', () => {
  for (const input of ['npm run test', 'https://example.org/a.ts', 'src/{name}.ts', 'src/*.ts', '@scope/foo', 'C:\\data\\a.ts']) assert.equal(isConcretePath(input), false, input);
  for (const input of ['src/main.ts', '.env', 'Dockerfile', 'src/components/', './config']) assert.equal(isConcretePath(input), true, input);
});

test('configuration selects files and records explicit exceptions', async t => {
  const root = await fixture(t, {
    'README.md': '`generated/schema.json`\n`real-missing.ts`',
    'AGENTS.md': '`not-selected.ts`',
    '.contextlint.json': { files: ['README.md'], ignore: [{ file: 'README.md', rule: 'CL001', reference: 'generated/schema.json', reason: 'Created by the schema generator.' }] },
  });
  const result = await lintProject(root);
  assert.deepEqual(result.files, ['README.md']);
  assert.equal(result.summary.suppressed, 1);
  assert.equal(result.suppressed[0].reason, 'Created by the schema generator.');
  assert.equal(result.diagnostics[0].reference, 'real-missing.ts');
  assert.equal((await lintProject(root, { files: ['AGENTS.md'] })).diagnostics[0].reference, 'not-selected.ts');
});

test('rejects invalid JSON, unknown options and unjustified exceptions', async t => {
  for (const config of ['{', { unknown: true }, { ignore: [{ rule: 'CL001', file: 'AGENTS.md', reference: 'x.ts' }] }, { files: [42] }, { ignoreDirectories: ['../outside'] }, { ignore: [{ rule: 'toString', file: 'a', reference: 'b', reason: 'c' }] }]) {
    const root = await fixture(t, { 'AGENTS.md': '', '.contextlint.json': config });
    await assert.rejects(lintProject(root));
  }
});

test('discovery includes nested agent and IDE instructions but skips generated directories', async t => {
  const root = await fixture(t, {
    'AGENTS.md': '', 'nested/CLAUDE.md': '', '.cursor/rules/base.mdc': '', '.github/instructions/base.instructions.md': '',
    '.github/copilot-instructions.md': '', 'node_modules/package/AGENTS.md': '`missing.ts`', 'custom/AGENTS.md': '`missing.ts`',
    '.contextlint.json': { ignoreDirectories: ['custom'] },
  });
  const result = await lintProject(root);
  assert.equal(result.summary.files, 5);
  assert.equal(result.summary.findings, 0);
});

test('missing selected file and empty discovery fail explicitly', async t => {
  const root = await fixture(t);
  await assert.rejects(lintProject(root), /No instruction files/);
  await assert.rejects(lintProject(root, { files: ['missing.md'] }), /Cannot scan/);
});

test('discovers skill bundles and resolves each resource from its own skill folder', async t => {
  const first = '.agents/skills/review/SKILL.md';
  const second = 'plugins/skills/publish/SKILL.md';
  const root = await fixture(t, {
    [first]: '\uFEFF---\r\nname: review\r\ndescription: "Use `metadata.md`"\r\n---\r\nUse `scripts/check.py` and [guide](references/guide.md).\r\nRead `/README.md`.\r\nUse `assets/draft.md`.',
    [second]: 'Use `scripts/check.py`.\nSee [outside](../../../../outside.md).',
    '.agents/skills/review/scripts/check.py': '',
    '.agents/skills/review/references/guide.md': '',
    'README.md': '',
    'assets/draft.md': '',
    'node_modules/unused/SKILL.md': '`ignored.md`',
  });
  const report = await lintProject(root);
  assert.deepEqual(report.files, [first, second]);
  assert.deepEqual(report.summary, { files: 2, references: 5, findings: 2, suppressed: 0, skipped: 1 });
  assert.deepEqual(report.diagnostics.map(item => [item.file, item.line, item.column, item.rule, item.evidence]), [
    [first, 7, 6, 'CL001', '.agents/skills/review/assets/draft.md'],
    [second, 1, 6, 'CL001', 'plugins/skills/publish/scripts/check.py'],
  ]);
  assert.deepEqual((await lintProject(root, { files: [first] })).diagnostics, report.diagnostics.slice(0, 1));
});

test('filename suggestions retain the first three indexed matches', async t => {
  const root = await fixture(t, {
    'AGENTS.md': '`old/guide.md`\n[moved](missing/guide.md)',
    'd/guide.md': '', 'c/guide.md': '', 'b/guide.md': '', 'a/guide.md': '',
  });
  const { diagnostics } = await lintProject(root);
  assert.deepEqual(diagnostics.map(item => item.candidates), Array(2).fill(['a/guide.md', 'b/guide.md', 'c/guide.md']));
});

test('does not inspect references outside the project', async t => {
  const root = await fixture(t, { 'AGENTS.md': '`../outside.ts`\n[x](../../outside.md)' });
  const result = await lintProject(root);
  assert.equal(result.summary.references, 0);
  assert.equal(result.summary.skipped, 2);
  await assert.rejects(lintProject(root, { files: ['../outside.md'] }), /outside/);
  await assert.rejects(lintProject(root, { config: '../outside.json' }), /inside the project/);
});

test('does not traverse a directory symlink, including explicit paths', async t => {
  const root = await fixture(t, { 'AGENTS.md': '[linked](linked/guide.md)' });
  const outside = await fixture(t, { 'guide.md': 'private' });
  try { await fs.symlink(outside, path.join(root, 'linked'), process.platform === 'win32' ? 'junction' : 'dir'); }
  catch (error) { if (error.code === 'EPERM') return t.skip('OS does not allow symlinks'); throw error; }
  const result = await lintProject(root);
  assert.equal(result.summary.findings, 0);
  assert.ok(result.skipped.some(item => item.reason.includes('symbolic link')));
  await assert.rejects(lintProject(root, { files: ['linked/guide.md'] }), /symlink/);
});

test('missing manifest is reported as skipped, malformed manifest as an error', async t => {
  const root = await fixture(t, { 'AGENTS.md': '`npm run test`' });
  assert.equal((await lintProject(root)).summary.skipped, 1);
  await fs.writeFile(path.join(root, 'package.json'), '{');
  await assert.rejects(lintProject(root), /Cannot read package.json/);
  await fs.writeFile(path.join(root, 'package.json'), '{"scripts":42}');
  await assert.rejects(lintProject(root), /Invalid scripts/);
});

test('a file does not satisfy a directory reference', async t => {
  const root = await fixture(t, { 'AGENTS.md': '`source/`', source: '' });
  assert.equal((await lintProject(root)).summary.findings, 1);
});

test('rejects oversized instruction files', async t => {
  const root = await fixture(t, { 'AGENTS.md': 'x'.repeat(1024 * 1024 + 1) });
  await assert.rejects(lintProject(root), /1 MiB/);
});

test('results are deterministic', async t => {
  const root = await fixture(t, { 'AGENTS.md': '`b.ts`\n`a.ts`', 'z/CLAUDE.md': '`c.ts`' });
  assert.deepEqual(await lintProject(root), await lintProject(root));
});

test('HTML escapes untrusted content and blocks external resources', async t => {
  const root = await fixture(t, { 'AGENTS.md': '`missing.ts`' });
  const report = await lintProject(root);
  report.diagnostics[0].message = '</script><img src=x onerror=alert(1)>';
  report.project = '<script>alert(1)</script>';
  const html = renderHtml(report);
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(!html.includes('<img src=x'));
  assert.ok(html.includes('Content-Security-Policy'));
  assert.ok(html.includes('sha256-'));
  assert.ok(!/<script[^>]+src=/.test(html));
  assert.ok(html.includes('paypal.com/paypalme/Miguelangelgf98'));
});

test('terminal controls and workflow-command injection are neutralized', async t => {
  const root = await fixture(t, { 'AGENTS.md': '`missing.ts`' });
  const report = await lintProject(root);
  report.diagnostics[0].message = '\x1b[31mhello\n::error::injected';
  report.diagnostics[0].file = 'a,b.md\n::error::injected';
  assert.ok(!renderText(report).includes('\x1b'));
  const output = renderGitHub(report);
  assert.ok(output.includes('%0A'));
  assert.ok(output.includes('%2C'));
  assert.equal(output.split('\n').filter(line => line.startsWith('::')).length, 1);
});

test('CLI exit codes distinguish success, findings and errors', async t => {
  const root = await fixture(t, { 'AGENTS.md': '`missing.ts`' });
  let result = spawnSync(process.execPath, [cli, root, '--format', 'json'], { encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.equal(JSON.parse(result.stdout).summary.findings, 1);
  await fs.writeFile(path.join(root, 'AGENTS.md'), 'All good.');
  result = spawnSync(process.execPath, [cli, root], { encoding: 'utf8' });
  assert.equal(result.status, 0);
  assert.match(result.stdout, /No stale references/);
  for (const args of [['--bogus'], ['--format', 'bad'], ['--file'], [root, '--file', 'missing.md']]) {
    result = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
    assert.equal(result.status, 2, args.join(' '));
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /ContextLint:/);
  }
});

test('CLI writes reports only on request and refuses to overwrite files', async t => {
  const root = await fixture(t, { 'AGENTS.md': '`missing.ts`' });
  const output = path.join(root, 'report.html');
  let result = spawnSync(process.execPath, [cli, root, '--format', 'html', '--output', output], { encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(await fs.readFile(output, 'utf8'), /<!doctype html>/);
  result = spawnSync(process.execPath, [cli, root, '--output', path.join(root, 'AGENTS.md')], { encoding: 'utf8' });
  assert.equal(result.status, 2);
  assert.equal(await fs.readFile(path.join(root, 'AGENTS.md'), 'utf8'), '`missing.ts`');
});

test('CLI help and version require no project', () => {
  assert.equal(spawnSync(process.execPath, [cli, '--help']).status, 0);
  assert.equal(spawnSync(process.execPath, [cli, '--version']).status, 0);
});
