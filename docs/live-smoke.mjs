import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { collection, quads } from '../src/collection.mjs';
import { equivalent, memory } from '../src/node.mjs';

const graph = process.env.ZOTERO_DKG_TEST_GRAPH;
if (graph) {
  const raw = JSON.parse(await readFile(new URL('../fixtures/reading-list.json', import.meta.url)));
  const label = 'Synthetic smoke run ' + randomUUID();
  const data = collection(raw, { label });
  const node = memory({ node: process.env.DKG_API_URL, token: process.env.DKG_AUTH_TOKEN, graph });
  const wanted = quads(data);
  assert.equal(await node.read(data.digest), null);
  const first = await node.import(data.digest, wanted);
  assert.equal(first.unchanged, false);
  assert.equal(first.triples, 30);
  assert.ok(equivalent(await node.read(data.digest), wanted));
  const second = await node.import(data.digest, wanted);
  assert.equal(second.unchanged, true);
  const updated = collection([{ ...raw[0], title: raw[0].title + ' — corrected' }, raw[1]], { label });
  assert.notEqual(updated.digest, data.digest);
  assert.equal((await node.import(updated.digest, quads(updated))).unchanged, false);
  assert.ok(equivalent(await node.read(data.digest), wanted));
  assert.ok(equivalent(await node.read(updated.digest), quads(updated)));
  console.log(JSON.stringify({ version: first.version, fixture: true, works: 2, triples: first.triples, replay: 'unchanged', priorSnapshot: 'preserved', newSnapshot: 'verified' }));
} else if (!process.env.NODE_TEST_CONTEXT) {
  throw new Error('Set ZOTERO_DKG_TEST_GRAPH to an existing disposable local project.');
}
