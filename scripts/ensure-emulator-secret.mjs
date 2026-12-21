// Creates functions/.secret.local from the example file so the Functions emulator can start.
// The emulator-only `demo-sky-to-stay` project sends requests to the local mock upstream, so a
// placeholder token is sufficient. Never put a real token in a committed file.
import { copyFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const target = fileURLToPath(new URL('../functions/.secret.local', import.meta.url));
const example = fileURLToPath(new URL('../functions/.secret.local.example', import.meta.url));

if (!existsSync(target)) {
  copyFileSync(example, target);
  console.log('Created functions/.secret.local with an emulator placeholder token.');
}
