import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { collection, difference, quads } from '../src/collection.mjs';
import { loopbackUrl, memory } from '../src/node.mjs';

const fixtures = JSON.parse(await readFile(new URL('../fixtures/reading-list.json', import.meta.url)));
const opts = { label: 'Demo library' };
const report = collection(fixtures, opts);

test('selected bibliography is deterministic despite row order and transient CSL IDs', () => {
  assert.deepEqual(collection([...fixtures].reverse().map(x => ({ ...x, id: 'changed' })), opts), report);
  assert.equal(report.records.length, 2);
  assert.equal(quads(report).length, 30);
  assert.equal(report.records.find(x => x.doi).doi, '10.5555/zotero-dkg-example');
});
test('duplicate normalized DOI collapses; conflicting metadata does not silently win', () => {
  const same = { ...fixtures[0], DOI: 'doi:10.5555/ZOTERO-DKG-EXAMPLE' };
  assert.equal(collection([fixtures[0], same], opts).collapsed, 1);
  assert.throws(() => collection([fixtures[0], { ...same, title: 'Another work' }], opts), /Conflicting/);
});
test('private fields stay out; links require opt-in and drop query/fragment/credentials', () => {
  const raw = JSON.stringify(quads(report));
  assert.doesNotMatch(raw, /Fictional annotation|do-not-import|example\.org/u);
  const withUrl = JSON.stringify(quads(collection(fixtures, { ...opts, includeUrls: true })));
  assert.match(withUrl, /https:\/\/example\.org\/illustrative-paper/u);
  assert.doesNotMatch(withUrl, /do-not-import|#notes/u);
  assert.equal(collection([{ ...fixtures[0], URL: 'https://me:pass@example.com' }], { ...opts, includeUrls: true }).records[0].url, '');
});
test('editing bibliography creates a new snapshot, preserving identity when DOI is unchanged', () => {
  const edited = collection([{ ...fixtures[0], title: 'Revised' }, fixtures[1]], opts);
  assert.notEqual(edited.digest, report.digest);
  assert.equal(edited.records.find(x => x.doi).id, report.records.find(x => x.doi).id);
});
test('RDF string escapes line breaks, quotes, backslashes, and controls', () => {
  const data = collection([{ title: 'a"\\b\n\t\u0000c' }], opts);
  assert.ok(quads(data).some(q => q.object === JSON.stringify('a"\\b\n\t\u0000c')));
});
test('bounds and malformed exports fail without producing a partial dataset', () => {
  assert.throws(() => collection([], opts), /1–1000/);
  assert.throws(() => collection([{ type: 'book' }], opts), /Missing title/);
  assert.throws(() => collection([null], opts), /Invalid item/);
  assert.throws(() => collection([{ title: 'a' }], {}), /--label/);
});

function fake({ version = '10.1.3', prior = null, corrupt = false } = {}) {
  let data = prior;
  const calls = [];
  const reply = (value, status = 200) => Response.json(value, { status });
  const fetcher = async (url, init) => {
    assert.equal(init.redirect, 'error');
    assert.equal(init.headers.authorization, 'Bearer fake-token');
    const p = new URL(url);
    const b = init.body ? JSON.parse(init.body) : null;
    calls.push([init.method, p.pathname, b]);
    if (p.pathname === '/api/status') return reply({ version });
    if (p.pathname === '/api/knowledge-assets') {
      assert.equal(b.contextGraphId, 'research');
      if (data) return reply({}, 409);
      data = [];
      return reply({}, 201);
    }
    if (p.pathname.endsWith('/wm/quads')) {
      assert.equal(p.searchParams.get('contextGraphId'), 'research');
      return data ? reply({ quads: data }) : reply({}, 404);
    }
    if (p.pathname.endsWith('/wm/write')) {
      assert.ok(b.quads.every(q => !Object.hasOwn(q, 'graph')));
      data = corrupt ? b.quads.slice(0, -1) : b.quads;
      return reply({});
    }
    assert.fail('Unexpected call ' + p.pathname);
  };
  return [memory({ token: 'fake-token', graph: 'research', fetcher }), calls];
}
test('only private Working Memory routes are used; replay makes no writes', async () => {
  const [node, calls] = fake();
  const tuples = quads(report);
  assert.equal((await node.import(report.digest, tuples)).unchanged, false);
  assert.equal((await node.import(report.digest, tuples)).unchanged, true);
  assert.equal((await node.read(report.digest)).length, 30);
  assert.equal(calls.filter(([m]) => m === 'POST').length, 2);
  assert.ok(calls.every(([, p]) => !/share|publish|register/.test(p)));
});
test('do not overwrite conflicting stored data or accept partial read-back', async () => {
  const tuples = quads(report);
  const [node, calls] = fake({ prior: tuples.slice(1) });
  await assert.rejects(node.import(report.digest, tuples), /Existing snapshot contents differ/);
  assert.equal(calls.filter(([m]) => m === 'POST').length, 0);
  const [corrupt] = fake({ corrupt: true });
  await assert.rejects(corrupt.import(report.digest, tuples), /exact Working Memory read-back/);
});
test('refuse wrong node version, nonloopback URLs, and unsafe graph configurations', async () => {
  const [node, calls] = fake({ version: '9.0.0' });
  await assert.rejects(node.import(report.digest, quads(report)), /DKG v10/);
  assert.equal(calls.length, 1);
  for (const url of ['https://example.org','http://example.org','http://127.0.0.1.example.org','http://127.0.0.1/extra','http://name@127.0.0.1'])
    assert.throws(() => loopbackUrl(url), /loopback/);
  assert.equal(loopbackUrl('http://[::1]:9200'), 'http://[::1]:9200');
  assert.throws(() => memory({ token: 'fake-token', graph: '../research' }), /existing DKG project/);
});

test('review delta without mutating either snapshot', () => {
  const updated = collection([{ ...fixtures[0], title: 'Revised' }, { title: 'Extra source' }], opts);
  const delta = difference(report, updated);
  assert.deepEqual(delta.added.map(x => x.title), ['Extra source']);
  assert.deepEqual(delta.removed.map(x => x.title), [fixtures[1].title]);
  assert.deepEqual(delta.changed[0].fields, ['title']);
});
