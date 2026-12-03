import { cp, writeFile } from 'node:fs/promises';

const source = new URL('../public/', import.meta.url);
const output = new URL('../dist/', import.meta.url);
await cp(source, output, {recursive: true});
await writeFile(new URL('.nojekyll', output), '');
