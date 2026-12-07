#!/usr/bin/env node
import { open } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { collection, difference, quads } from './collection.mjs';
import { memory } from './node.mjs';

const usage = [
  'zotero-dkg preview --file collection.json --label "Reading List" [--include-urls]',
  'zotero-dkg import  --file collection.json --label "Reading List" --graph research [--include-urls]',
  'zotero-dkg diff    --before old.json --file new.json --label "Reading List" [--include-urls]',
  'zotero-dkg read    --snapshot <sha256> --graph research',
  '',
  'Export a Zotero collection as CSL JSON. Use an existing DKG v10 project.',
  'Import writes only to private Working Memory. It never shares or publishes.',
  'DKG_API_URL defaults to http://127.0.0.1:9200. DKG_AUTH_TOKEN is required for import/read.',
].join('\n');
async function readInput(path) {
  if (!path) throw new Error('Provide a Zotero CSL JSON file with --file.');
  const handle = await open(path, 'r');
  try {
    const s = await handle.stat();
    if (!s.isFile() || s.size > 8 * 1024 * 1024) throw new Error('Use a regular CSL JSON file no larger than 8 MiB.');
    // Read at most the maximum even if the file changes between stat and read.
    const stream = handle.createReadStream({ end: 8 * 1024 * 1024, autoClose: false });
    const chunks = [];
    let size = 0;
    for await (const chunk of stream) {
      size += chunk.length;
      if (size > 8 * 1024 * 1024) throw new Error('CSL JSON file is too large.');
      chunks.push(chunk);
    }
    try { return JSON.parse(Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/u, '')); }
    catch { throw new Error('File is not valid CSL JSON.'); }
  } finally { await handle.close(); }
}

async function run() {
  const [command, ...args] = process.argv.slice(2);
  if ([undefined, '--help', '-h'].includes(command)) { console.log(usage); return; }
  if (!['preview','diff','import','read'].includes(command)) throw new Error('Unknown command; use --help.');
  const string = { type: 'string' };
  const fromFile = { file: string, label: string, 'include-urls': { type: 'boolean' } };
  const options = command === 'read' ? { graph: string, snapshot: string }
    : command === 'preview' ? fromFile : command === 'diff' ? { ...fromFile, before: string } : { ...fromFile, graph: string };
  const { values } = parseArgs({ args, options, strict: true });
  if (command === 'read') {
    const result = await memory({ node: process.env.DKG_API_URL, token: process.env.DKG_AUTH_TOKEN, graph: values.graph }).read(values.snapshot ?? '');
    if (!result) throw new Error('Snapshot not found in Working Memory.');
    console.log(JSON.stringify({ graph: values.graph, digest: values.snapshot, quads: result }, null, 2));
    return;
  }
  const settings = { label: values.label, includeUrls: values['include-urls'] };
  const data = collection(await readInput(values.file), settings);
  if (command === 'diff') {
    console.log(JSON.stringify(difference(collection(await readInput(values.before), settings), data), null, 2));
    return;
  }
  const triples = quads(data);
  if (command === 'preview') console.log(JSON.stringify({ layer: 'local preview; no node call', ...data, quads: triples }, null, 2));
  else {
    const result = await memory({ node: process.env.DKG_API_URL, token: process.env.DKG_AUTH_TOKEN, graph: values.graph }).import(data.digest, triples);
    console.log(JSON.stringify({ layer: 'WM', snapshot: data.snapshot, digest: data.digest, works: data.records.length, ...result }, null, 2));
  }
}

try {
  await run();
} catch (error) {
  console.error('zotero-dkg: ' + error.message);
  process.exitCode = 1;
}
