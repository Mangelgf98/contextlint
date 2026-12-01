import { createHash } from 'node:crypto';
import { RULES } from './index.mjs';

const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const safeTerminal = value => String(value).replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g, '');

export function renderText(report) {
  const s = report.summary;
  const lines = [`ContextLint ${report.version} / ${safeTerminal(report.project)}`, '', `${s.files} instruction file${s.files === 1 ? '' : 's'} scanned · ${s.references} references checked`, ''];
  for (const item of report.diagnostics) {
    lines.push(`${safeTerminal(item.file)}:${item.line}:${item.column}  ${item.rule}`, `  ${safeTerminal(item.message)}`, `  ${safeTerminal(item.suggestion)}`, '');
  }
  lines.push(s.findings ? `${s.findings} reference${s.findings === 1 ? '' : 's'} need review.` : 'No stale references found in the supported checks.');
  if (s.suppressed) lines.push(`${s.suppressed} finding(s) ignored with a documented reason.`);
  if (s.skipped) {
    lines.push(`${s.skipped} item(s) skipped:`);
    for (const item of report.skipped.slice(0, 10)) lines.push(`  ${safeTerminal(item.file)}${item.line ? `:${item.line}` : ''}: ${safeTerminal(item.reason)}`);
    if (s.skipped > 10) lines.push('  See JSON or HTML output for the complete list.');
  }
  lines.push('Local analysis. No repository commands executed.');
  return lines.join('\n') + '\n';
}

function annotation(value, property = false) {
  let result = safeTerminal(value).replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
  if (property) result = result.replaceAll(':', '%3A').replaceAll(',', '%2C');
  return result;
}

export function renderGitHub(report) {
  const output = report.diagnostics.map(item => `::warning file=${annotation(item.file, true)},line=${item.line},col=${item.column},title=${item.rule}::${annotation(item.message)} ${annotation(item.suggestion)}`);
  // Never print untrusted document content on a raw workflow-command line.
  output.push(`ContextLint: ${report.summary.findings} findings in ${report.summary.files} files; ${report.summary.skipped} skipped.`);
  return output.join('\n') + '\n';
}

const css = `
:root{color-scheme:dark;--bg:#0d1117;--panel:#141a23;--line:#28313e;--muted:#9ca9ba;--text:#edf2f7;--accent:#a9ef83;--amber:#f2c27a;font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font-size:15px;line-height:1.6}a{color:inherit}button,input{font:inherit}button:focus-visible,input:focus-visible,a:focus-visible,summary:focus-visible{outline:2px solid var(--accent);outline-offset:4px}.shell{max-width:1180px;padding:0 40px;margin:auto}header{border-bottom:1px solid var(--line)}.top{height:88px;display:flex;align-items:center;justify-content:space-between;gap:16px}.brand{display:flex;align-items:center;gap:13px;text-decoration:none;font-size:21px;font-weight:720;letter-spacing:-.8px}.mark{display:grid;place-items:center;width:36px;height:36px;border:1px solid var(--accent);color:var(--accent);border-radius:10px;font-family:monospace;font-size:22px;letter-spacing:-5px;padding-right:5px}.topnav{display:flex;gap:24px;align-items:center;font-size:13px;color:var(--muted)}.support{border:1px solid var(--line);padding:7px 12px;border-radius:8px;text-decoration:none}.eyebrow{font:12px ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:2px;color:var(--accent);text-transform:uppercase;margin:0 0 16px}.hero{padding:56px 0 30px;display:flex;justify-content:space-between;align-items:start;gap:24px}h1{font-size:clamp(32px,5vw,48px);letter-spacing:-2px;line-height:1.12;margin:0 0 18px;font-weight:650}p{margin:0}.intro{color:var(--muted);max-width:640px;font-size:16px}.status{display:inline-flex;white-space:nowrap;gap:8px;align-items:center;border:1px solid #526044;background:#1b271b;color:var(--accent);padding:7px 12px;border-radius:30px;font-size:12px}.status.warn{color:var(--amber);background:#282219;border-color:#55422b}.dot{height:6px;width:6px;background:currentColor;border-radius:50%}.metadata{display:flex;gap:20px;color:var(--muted);font:12px ui-monospace,Consolas,monospace;flex-wrap:wrap;margin-bottom:32px}.metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:1px;background:var(--line);border:1px solid var(--line);border-radius:12px;overflow:hidden;margin-bottom:36px}.metric{padding:22px 24px;background:var(--panel)}.metric strong{display:block;font-size:32px;font-weight:550;letter-spacing:-1px}.metric span{font-size:12px;color:var(--muted)}.metric:first-child strong{color:var(--amber)}.metric.clear:first-child strong{color:var(--accent)}.toolbar{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:20px;flex-wrap:wrap}.filters{display:flex;gap:6px;flex-wrap:wrap}.filter{border:1px solid transparent;background:transparent;color:var(--muted);padding:7px 12px;border-radius:7px;cursor:pointer;font-size:13px}.filter[aria-pressed=true]{background:#263022;border-color:#4b613e;color:var(--accent)}.search{background:var(--panel);border:1px solid var(--line);color:var(--text);padding:9px 13px;border-radius:7px;width:240px;font-size:13px}.search::placeholder{color:var(--muted)}.sr{position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap}.finding{border:1px solid var(--line);background:var(--panel);border-radius:10px;margin-bottom:12px;padding:22px 24px}.findinghead{display:flex;align-items:center;gap:12px;flex-wrap:wrap;font-size:12px;margin-bottom:12px}.rule{font:11px ui-monospace,Consolas,monospace;color:var(--amber);background:#30281f;border-radius:5px;padding:2px 7px}.location{font-family:ui-monospace,Consolas,monospace;color:var(--muted);overflow-wrap:anywhere}.finding h2{font-size:17px;letter-spacing:-.2px;font-weight:550;margin:0 0 12px;overflow-wrap:anywhere}.evidence{display:flex;gap:12px;align-items:baseline;flex-wrap:wrap;color:var(--muted);font-size:12px}.evidence code{color:#cbd6e4;overflow-wrap:anywhere}code{font-family:ui-monospace,Consolas,monospace}.advice{font-size:13px;color:var(--muted);border-top:1px solid var(--line);padding-top:12px;margin-top:16px;overflow-wrap:anywhere}.advice span{color:var(--accent);margin-right:7px}.empty{padding:48px 24px;text-align:center;border:1px dashed var(--line);border-radius:10px;color:var(--muted)}.empty strong{display:block;color:var(--text);font-size:21px;margin-bottom:8px}.sectiontitle{font-size:13px;font-weight:500;color:var(--muted);margin:28px 0 14px}details{border:1px solid var(--line);border-radius:10px;margin-top:16px;overflow:hidden}summary{cursor:pointer;padding:16px 20px;font-size:13px;background:var(--panel)}.detailbody{padding:4px 20px 18px;color:var(--muted);font-size:13px}.detailbody li{margin:10px 0;overflow-wrap:anywhere}.detailbody ul{padding-left:18px}.scope{margin:32px 0;background:#11191b;border-left:2px solid #577968;padding:17px 20px;font-size:13px;color:var(--muted)}.scope strong{color:var(--text)}footer{margin-top:44px;border-top:1px solid var(--line);padding:24px 0 32px;color:var(--muted);font-size:12px}.footerrow{display:flex;justify-content:space-between;gap:20px;flex-wrap:wrap}[hidden]{display:none!important}@media(max-width:680px){.shell{padding:0 20px}.top{height:74px}.topnav{gap:12px}.topnav .source{display:none}.hero{padding-top:36px;display:block}.hero .status{margin-top:22px}.metrics{grid-template-columns:repeat(2,1fr)}.metric{padding:17px 20px}.search{width:100%}.toolbar{gap:14px}.finding{padding:18px}h1{letter-spacing:-1.3px}.metadata{gap:12px}}@media print{body{background:#fff;color:#111;--panel:#fff;--muted:#444;--line:#ddd;--text:#111;--accent:#365b25;--amber:#674512}.topnav,.toolbar{display:none}.finding{break-inside:avoid}.shell{max-width:none;padding:0}details{break-inside:avoid}}
`;

const script = `
const cards = [...document.querySelectorAll('.finding')];
const buttons = [...document.querySelectorAll('.filter')];
let rule = 'all';
const search = document.querySelector('#search');
function update() {
  const term = search.value.toLocaleLowerCase();
  let count = 0;
  for (const card of cards) {
    const show = (rule === 'all' || card.dataset.rule === rule) && card.textContent.toLocaleLowerCase().includes(term);
    card.hidden = !show;
    if (show) count++;
  }
  document.querySelector('#visible-count').textContent = count + ' finding' + (count === 1 ? '' : 's') + ' shown';
  document.querySelector('#no-matches').hidden = count !== 0 || cards.length === 0;
}
for (const button of buttons) button.addEventListener('click', () => {
  rule = button.dataset.rule;
  for (const item of buttons) item.setAttribute('aria-pressed', String(item === button));
  update();
});
search.addEventListener('input', update);
update();
`;

export function renderHtml(report) {
  const h = escapeHtml;
  const s = report.summary;
  const hash = value => createHash('sha256').update(value).digest('base64');
  const csp = `default-src 'none'; script-src 'sha256-${hash(script)}'; style-src 'sha256-${hash(css)}'; base-uri 'none'; form-action 'none'; img-src 'none'`;
  const cards = report.diagnostics.map(item => `<article class="finding" data-rule="${h(item.rule)}"><div class="findinghead"><span class="rule">${h(item.rule)}</span><span class="location">${h(item.file)}:${item.line}:${item.column}</span></div><h2>${h(item.message)}</h2><div class="evidence"><span>RESOLVED AGAINST</span><code>${h(item.evidence)}</code></div><p class="advice"><span>Review</span>${h(item.suggestion)}</p></article>`).join('');
  const list = items => `<ul>${items.map(item => `<li><code>${h(item.file)}${item.line ? `:${item.line}` : ''}</code> &mdash; ${h(item.reason)}</li>`).join('')}</ul>`;
  const filters = [['all', 'All findings'], ['CL001', 'Paths'], ['CL002', 'Scripts'], ['CL003', 'Links']].map(([key, label]) => `<button class="filter" data-rule="${key}" aria-pressed="${key === 'all'}" type="button">${label}</button>`).join('');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="${h(csp)}"><meta name="color-scheme" content="dark light"><title>ContextLint / ${h(report.project)}</title><style>${css}</style></head>
<body><header><div class="shell top"><a class="brand" href="https://github.com/Mangelgf98/contextlint" rel="noreferrer"><span class="mark" aria-hidden="true">[]</span>contextlint</a><nav class="topnav" aria-label="Project"><a class="source" href="https://github.com/Mangelgf98/contextlint" rel="noreferrer">Source code ↗</a><a class="support" href="https://www.paypal.com/paypalme/Miguelangelgf98" rel="noreferrer">Support the project ↗</a></nav></div></header>
<main class="shell"><section class="hero" aria-labelledby="heading"><div><p class="eyebrow">AI context / reference audit</p><h1 id="heading">Keep your instructions<br>grounded in your code.</h1><p class="intro">A local check of the paths, npm scripts and Markdown links<br class="desktop"> your AI instructions refer to.</p></div><span class="status ${s.findings ? 'warn' : ''}"><span class="dot"></span>${s.findings ? 'Review needed' : 'Checks passed'}</span></section>
<div class="metadata"><span>PROJECT &nbsp;${h(report.project)}</span><span>ENGINE &nbsp;v${h(report.version)}</span><span>LOCAL ANALYSIS</span></div>
<section class="metrics" aria-label="Audit summary"><div class="metric ${s.findings ? '' : 'clear'}"><strong>${s.findings}</strong><span>Findings to review</span></div><div class="metric"><strong>${s.references}</strong><span>References checked</span></div><div class="metric"><strong>${s.files}</strong><span>Instruction files</span></div><div class="metric"><strong>${s.suppressed + s.skipped}</strong><span>Ignored or skipped items</span></div></section>
<div class="toolbar"><div class="filters" role="group" aria-label="Filter by rule">${filters}</div><label class="sr" for="search">Search findings</label><input id="search" class="search" type="search" placeholder="Search files or references…" autocomplete="off"></div>
<p id="visible-count" class="sectiontitle" role="status" aria-live="polite">${s.findings} findings shown</p><section aria-label="Findings">${cards}${s.findings ? '' : '<div class="empty"><strong>No stale references found.</strong>The supported checks passed. Review the coverage notes below.</div>'}<div class="empty" id="no-matches" hidden><strong>No matching findings.</strong>Try another filter or search term.</div></section>
<details><summary>Scanned instructions (${s.files})</summary><div class="detailbody"><ul>${report.files.map(file => `<li><code>${h(file)}</code></li>`).join('')}</ul></div></details>
${s.suppressed ? `<details><summary>Documented exceptions (${s.suppressed})</summary><div class="detailbody">${list(report.suppressed)}</div></details>` : ''}
${s.skipped ? `<details><summary>Skipped items (${s.skipped})</summary><div class="detailbody">${list(report.skipped)}</div></details>` : ''}
<details><summary>What these checks cover</summary><div class="detailbody"><ul>${Object.entries(RULES).map(([id, rule]) => `<li><code>${id}</code> &mdash; ${h(rule.description)}</li>`).join('')}</ul><p>Relative inline paths in SKILL.md resolve from the skill folder. Other inline paths resolve from the project root. Relative Markdown links resolve from their document. npm scripts resolve from the nearest ancestor package.json. External URLs and heading anchors are not checked. Shell commands are never executed. Semantic correctness is outside this audit.</p></div></details>
<aside class="scope"><strong>Evidence, not a verdict.</strong> Findings identify concrete reference mismatches. Matching filenames are suggestions to review. A passing audit does not certify instruction quality or security.</aside></main>
<footer><div class="shell footerrow"><span>ContextLint · Open source under the MIT license</span><span>No uploads. No model calls. No telemetry.</span></div></footer><script>${script}</script></body></html>\n`;
}
