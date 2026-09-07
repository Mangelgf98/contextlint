import fs from 'node:fs/promises';
import { spawnSync } from 'node:child_process';

let count = 0;
for (const directory of ['bin', 'src', 'scripts', 'test']) {
  for (const entry of await fs.readdir(directory, { recursive: true })) {
    if (!entry.endsWith('.mjs')) continue;
    const result = spawnSync(process.execPath, ['--check', `${directory}/${entry}`], { stdio: 'inherit' });
    if (result.status !== 0) process.exit(result.status ?? 1);
    count++;
  }
}
console.log(`Syntax checked: ${count} modules.`);
