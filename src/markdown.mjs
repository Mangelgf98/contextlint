// Deliberately conservative: concrete inline paths, simple npm commands and
// Markdown destinations. This is not a complete CommonMark parser.
const PATH_EXTENSIONS = /\.(?:[cm]?[jt]sx?|jsonc?|ya?ml|toml|mdx?|mdc|txt|html?|css|scss|less|svelte|vue|py|go|rs|java|sh|ps1|sql|graphql|gql|xml|ini|cfg|conf|lock|svg|png|jpe?g|webp|gif|pdf|wasm)$/i;

export function isConcretePath(value) {
  if (!value || /[\s*?{}<>|`]/.test(value)) return false;
  if (/^(?:[a-z][\w+.-]*:|#|@|~|\/\/)/i.test(value)) return false;
  if (value.includes('=') || value.includes('(') || value.includes(')')) return false;
  if (value.startsWith('-') || value === '/' || value === '.' || value === '..') return false;
  return value.startsWith('./') || value.startsWith('../') || value.endsWith('/') || PATH_EXTENSIONS.test(value) || /^(?:\.[\w.-]+|Dockerfile|Makefile)$/.test(value);
}

function stripComments(text) {
  // Preserve offsets so every diagnostic points to the original source.
  return text.replace(/<!--[\s\S]*?(?:-->|$)/g, match => match.replace(/[^\r\n]/g, ' '));
}

function parseDestination(input, start) {
  let index = start;
  while (input[index] === ' ' || input[index] === '\t') index++;
  if (input[index] === '<') {
    const end = input.indexOf('>', index + 1);
    return end < 0 ? null : { value: input.slice(index + 1, end), start: index + 1, end: end + 1 };
  }
  const begin = index;
  let depth = 0;
  for (; index < input.length; index++) {
    const char = input[index];
    if (char === '\\' && index + 1 < input.length) { index++; continue; }
    if (char === '(') depth++;
    if (char === ')') { if (depth === 0) break; depth--; }
    if (/\s/.test(char) && depth === 0) break;
  }
  return index === begin ? null : { value: input.slice(begin, index).replace(/\\([() ])/g, '$1'), start: begin, end: index };
}

function commands(text, line, column, refs, skipped) {
  const pattern = /\bnpm\s+run(?:-script)?\s+([\w:@./-]+)/g;
  let match;
  while ((match = pattern.exec(text))) {
    const name = match[1];
    if (name.startsWith('-') || /[$}{]/.test(text[pattern.lastIndex] ?? '')) continue;
    // A preceding shell operation changes scope. Do not guess its semantics.
    if (/\b(?:cd|pushd)\b|--prefix|--workspace|(?:^|\s)-w(?:\s|=)|\$|`|\$\{|[;&|]/.test(text.slice(0, match.index)) || /--(?:prefix|workspace|workspaces)\b|(?:^|\s)-w(?:\s|=)/.test(text.slice(match.index))) {
      skipped.push({ line, reason: 'Command has a shell or workspace scope that is not supported.' });
      continue;
    }
    refs.push({ kind: 'script', value: name, line, column: column + match.index });
  }
}

export function extractReferences(source, { skipFrontmatter = false } = {}) {
  if (skipFrontmatter) {
    // Keep source locations intact and exclude YAML before parsing Markdown comments.
    source = source.replace(/^\uFEFF?---[ \t]*(?=\r?\n)[\s\S]*?\n(?:---|\.\.\.)[ \t]*(?=\r?\n|$)/, header => header.replace(/[^\n]/g, ''));
  }
  const lines = stripComments(source).split(/\r?\n/);
  const refs = [];
  const skipped = [];
  let fence = null;
  for (let index = 0; index < lines.length; index++) {
    const text = lines[index];
    const line = index + 1;
    if (text.length > 16384) { skipped.push({ line, reason: 'Line exceeds the 16 KiB parsing limit.' }); continue; }
    const marker = text.match(/^\s{0,3}(`{3,}|~{3,})(.*)$/);
    if (fence) {
      if (marker && marker[1][0] === fence.char && marker[1].length >= fence.length && !marker[2].trim()) { fence = null; continue; }
      if (fence.shell) {
        if (/\b(?:cd|pushd)\s/.test(text)) fence.scoped = true;
        if (fence.scoped && /\bnpm\s+run/.test(text)) skipped.push({ line, reason: 'Command follows a directory change in a shell block.' });
        else commands(text, line, 1, refs, skipped);
      }
      continue;
    }
    if (marker) {
      fence = { char: marker[1][0], length: marker[1].length, shell: /^(?:sh|bash|shell|console|terminal|zsh|powershell|pwsh|cmd|bat)$/i.test(marker[2].trim()) };
      continue;
    }
    if (/^(?: {4}|\t)/.test(text)) continue;
    const codeRanges = [];
    const code = /(`+)([^`]+?)\1(?!`)/g;
    let match;
    while ((match = code.exec(text))) {
      const value = match[2].trim();
      const column = match.index + match[1].length + 1;
      codeRanges.push([match.index, code.lastIndex]);
      if (isConcretePath(value)) refs.push({ kind: 'path', value, line, column });
      commands(value, line, column, refs, skipped);
    }
    let visible = '';
    let offset = 0;
    for (const [start, end] of codeRanges) { visible += text.slice(offset, start) + ' '.repeat(end - start); offset = end; }
    visible += text.slice(offset);
    const links = /!?\[[^\]\n]*\]\(/g;
    while ((match = links.exec(visible))) {
      const destination = parseDestination(text, links.lastIndex);
      if (destination && /^\s*(?:(?:"[^"]*"|'[^']*')\s*)?\)/.test(text.slice(destination.end))) refs.push({ kind: 'link', value: destination.value, line, column: destination.start + 1 });
    }
    const definition = visible.match(/^\s{0,3}\[[^\]]+\]:\s*/);
    if (definition) {
      const destination = parseDestination(text, definition[0].length);
      if (destination) refs.push({ kind: 'link', value: destination.value, line, column: destination.start + 1 });
    }
  }
  return { refs, skipped };
}
